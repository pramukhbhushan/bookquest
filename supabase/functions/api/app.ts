// HTTP handler for the `api` Edge Function. Platform-free (Request → Response), so it is tested in Node.
// Routes (served at /functions/v1/api/...):
//   POST /recommend         ranked books for a kid (no login; stores nothing)
//   GET  /authors?name=     kid-friendly books by an author
//   GET  /books/search?q=   grown-ups only (x-grownup-key header)
//   GET  /catalog           curated catalog with tags
//   GET  /cover?book=|olid= cover image proxy, so kid browsers never contact third parties
//   GET  /health            status
import {
  normAuthor,
  parseRecommendRequest,
  recommend,
  type CatalogBook,
  type RecommendedBook,
} from "../../../packages/recs/src/index.ts";
import { GoogleBooks, OpenLibrary, isKidSubjects, type OlDoc } from "../_shared/books.ts";
import type { MemoryCache } from "../_shared/cache.ts";
import { findDiscoveries } from "../_shared/discovery.ts";
import type { PoliteHttp } from "../_shared/http.ts";

export interface AppDeps {
  /** Approved catalog books (DB first, bundled JSON fallback). */
  loadCatalog: () => Promise<{ books: CatalogBook[]; source: "db" | "bundled" }>;
  ol: OpenLibrary;
  google: GoogleBooks;
  http: PoliteHttp;
  memoryCache: MemoryCache;
  enqueueForReview?: (doc: OlDoc, genre: string) => Promise<void>;
  gameOrigins: string[];
  grownupKey?: string;
  liveDiscovery: boolean;
  /** Public base URL of this function, e.g. https://xyz.supabase.co/functions/v1/api */
  publicBase: string;
  rateLimitPerMinute?: number;
  now?: () => number;
}

const COVER_HOSTS = new Set(["covers.openlibrary.org", "books.google.com", "books.googleusercontent.com"]);

export function createApp(deps: AppDeps) {
  const now = deps.now ?? Date.now;
  const limit = deps.rateLimitPerMinute ?? 60;
  // In-memory, per-instance rate limit. IPs live in memory for at most a minute; never logged or stored.
  const buckets = new Map<string, { n: number; reset: number }>();

  function rateLimited(req: Request): boolean {
    const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "anon";
    const t = now();
    const b = buckets.get(ip);
    if (!b || b.reset < t) {
      buckets.set(ip, { n: 1, reset: t + 60_000 });
      if (buckets.size > 10_000) buckets.clear();
      return false;
    }
    return ++b.n > limit;
  }

  function cors(req: Request): Record<string, string> {
    const origin = req.headers.get("origin") ?? "";
    const allowed = deps.gameOrigins.includes(origin) ? origin : deps.gameOrigins[0] ?? "";
    return {
      "Access-Control-Allow-Origin": allowed,
      "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
      "Access-Control-Allow-Headers": "content-type, x-grownup-key, apikey, authorization",
      Vary: "Origin",
    };
  }

  const json = (req: Request, body: unknown, status = 200, extra: Record<string, string> = {}) =>
    new Response(JSON.stringify(body), {
      status,
      headers: { "Content-Type": "application/json", "Cache-Control": "no-store", ...cors(req), ...extra },
    });

  const coverFor = (b: CatalogBook): string | null =>
    b.coverId || b.googleCover ? `${deps.publicBase}/cover?book=${encodeURIComponent(b.id)}` : null;
  const olCover = (id: number) => `${deps.publicBase}/cover?olid=${id}`;

  async function handleRecommend(req: Request) {
    let body: unknown;
    try {
      body = await req.json();
    } catch {
      return json(req, { error: "body must be JSON" }, 400);
    }
    const parsed = parseRecommendRequest(body);
    if (!parsed.ok) return json(req, { error: parsed.error }, 400);
    const r = parsed.value;
    const { books: catalog } = await deps.loadCatalog();
    const result = recommend(r, catalog, { coverUrl: coverFor });

    if (result.needsDiscovery && result.storyTypes[0]) {
      const exclude = new Set([...(r.booksRead ?? []), ...(r.ratings ?? []).map((x) => x.bookId)]);
      try {
        const found = await findDiscoveries(
          { ol: deps.ol, google: deps.google, catalog, coverUrl: olCover, enqueueForReview: deps.enqueueForReview },
          result.storyTypes[0],
          r.grade,
          exclude,
          { liveToKids: deps.liveDiscovery, max: 1 },
        );
        const pageSize = r.pageSize ?? 3;
        // Fill an empty slot, otherwise replace the weakest pick on the page.
        for (const d of found) {
          if (result.books.length < pageSize) result.books.push(d);
          else result.books[result.books.length - 1] = d;
        }
      } catch {
        // API down: curated results only. The spec requires recommendations to keep working.
      }
    }
    return json(req, result);
  }

  async function handleAuthors(req: Request, url: URL) {
    const name = url.searchParams.get("name") ?? "";
    if (!/^[\p{L}\p{M} .'’-]{2,80}$/u.test(name)) return json(req, { error: "name must be an author name" }, 400);
    const { books: catalog } = await deps.loadCatalog();
    const n = normAuthor(name);
    const books: RecommendedBook[] = catalog
      .filter((b) => b.authors.some((a) => normAuthor(a) === n))
      .map((b) => ({
        id: b.id, title: b.title, author: b.author, coverUrl: coverFor(b), genre: b.genre,
        gradeBands: b.gradeBands, reason: `More from ${name}`, source: "catalog", score: 0,
      }));
    let live = 0;
    try {
      const docs = await deps.ol.authorBooks(name);
      for (const d of docs) await deps.enqueueForReview?.(d, "unknown").catch(() => {});
      if (deps.liveDiscovery) {
        const have = new Set(books.map((b) => normAuthor(b.title)));
        for (const d of docs) {
          if (!d.cover_i || have.has(normAuthor(d.title))) continue;
          books.push({
            id: `ol:${d.key.replace("/works/", "")}`, title: d.title, author: (d.author_name ?? [name]).join(" & "),
            coverUrl: olCover(d.cover_i), genre: catalog.find((b) => b.authors.some((a) => normAuthor(a) === n))?.genre ?? "adventure",
            gradeBands: [], reason: "New discovery!", source: "discovery", score: 0,
          });
          if (++live >= 6) break;
        }
      }
    } catch {
      /* Open Library down → catalog results only */
    }
    return json(req, { author: name, books });
  }

  async function handleSearch(req: Request, url: URL) {
    if (!deps.grownupKey || req.headers.get("x-grownup-key") !== deps.grownupKey) {
      return json(req, { error: "grown-ups only" }, 401);
    }
    const q = (url.searchParams.get("q") ?? "").trim();
    if (q.length < 2 || q.length > 100) return json(req, { error: "q must be 2–100 characters" }, 400);
    const { books: catalog } = await deps.loadCatalog();
    const nq = normAuthor(q);
    const inCatalog = catalog.filter((b) => normAuthor(`${b.title} ${b.author}`).includes(nq));
    let openLibrary: { title: string; authors: string[]; olWorkKey: string; coverUrl: string | null; kidSubjects: boolean }[] = [];
    let olError: string | undefined;
    try {
      const docs = await deps.ol.searchBooks(q, 20);
      openLibrary = docs
        .filter((d) => isKidSubjects(d.subject))
        .map((d) => ({ title: d.title, authors: d.author_name ?? [], olWorkKey: d.key, coverUrl: d.cover_i ? olCover(d.cover_i) : null, kidSubjects: true }));
    } catch {
      olError = "Open Library is unavailable right now";
    }
    return json(req, { q, inCatalog, openLibrary, ...(olError && { olError }) });
  }

  async function handleCover(req: Request, url: URL) {
    let upstream: string | undefined;
    const bookId = url.searchParams.get("book");
    const olid = url.searchParams.get("olid");
    if (bookId) {
      const { books } = await deps.loadCatalog();
      const b = books.find((x) => x.id === bookId);
      upstream = b?.coverId ? OpenLibrary.coverUrl(b.coverId, "M") : b?.googleCover;
    } else if (olid && /^\d{1,12}$/.test(olid)) {
      upstream = OpenLibrary.coverUrl(Number(olid), "M");
    }
    if (!upstream || !COVER_HOSTS.has(new URL(upstream).host)) return new Response("not found", { status: 404, headers: cors(req) });
    try {
      const res = await deps.http.get(upstream, { retries: 1, timeoutMs: 6000 });
      return new Response(res.body, {
        headers: {
          "Content-Type": res.headers.get("content-type") ?? "image/jpeg",
          "Cache-Control": "public, max-age=2592000, immutable",
          ...cors(req),
        },
      });
    } catch {
      return new Response("cover unavailable", { status: 502, headers: cors(req) });
    }
  }

  return async function handle(req: Request): Promise<Response> {
    const url = new URL(req.url);
    // Supabase passes paths like /api/recommend; also accept /functions/v1/api/recommend and /recommend.
    const path = url.pathname.replace(/^.*?\/api(?=\/|$)/, "") || "/";
    if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors(req) });
    if (path !== "/cover" && path !== "/health" && rateLimited(req)) return json(req, { error: "slow down" }, 429);

    try {
      if (req.method === "POST" && path === "/recommend") return await handleRecommend(req);
      if (req.method === "GET" && path === "/authors") return await handleAuthors(req, url);
      if (req.method === "GET" && path === "/books/search") return await handleSearch(req, url);
      if (req.method === "GET" && path === "/cover") return await handleCover(req, url);
      if (req.method === "GET" && path === "/catalog") {
        const { books } = await deps.loadCatalog();
        return json(req, { books: books.map((b) => ({ ...b, coverUrl: coverFor(b) })) }, 200, { "Cache-Control": "public, max-age=300" });
      }
      if (req.method === "GET" && path === "/health") {
        const { books, source } = await deps.loadCatalog();
        return json(req, {
          ok: true,
          catalogCount: books.length,
          catalogSource: source,
          liveDiscovery: deps.liveDiscovery,
          googleBooks: deps.google.enabled,
          cache: { entries: deps.memoryCache.size, hits: deps.memoryCache.hits, misses: deps.memoryCache.misses },
        });
      }
      return json(req, { error: "not found" }, 404);
    } catch (e) {
      console.error("api error", path, e instanceof Error ? e.message : e);
      return json(req, { error: "something went wrong" }, 500);
    }
  };
}
