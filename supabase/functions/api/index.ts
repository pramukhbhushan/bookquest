// Deno entry point for the Supabase Edge Function `api`. All logic lives in app.ts.
// Env (set with `npx supabase secrets set ...`; SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are provided automatically):
//   GOOGLE_BOOKS_API_KEY, NYT_API_KEY, OPEN_LIBRARY_CONTACT, GROWNUP_KEY, GAME_ORIGIN (comma-separated), LIVE_DISCOVERY
import bundled from "../../../data/catalog.json" with { type: "json" };
import type { CatalogBook } from "../../../packages/recs/src/index.ts";
import { GoogleBooks, MIN_GAP_MS, OpenLibrary, olUserAgent, type OlDoc } from "../_shared/books.ts";
import { MemoryCache, SupabaseRestCache, TieredCache, supabaseAuthHeaders } from "../_shared/cache.ts";
import { PoliteHttp } from "../_shared/http.ts";
import { createApp } from "./app.ts";

const env = (k: string) => Deno.env.get(k) ?? undefined;
const SUPABASE_URL = env("SUPABASE_URL")!;
// SUPABASE_SECRET_KEY: optional new-style sb_secret_ key set as a function secret; otherwise the auto-provided legacy key.
const SERVICE_KEY = (env("SUPABASE_SECRET_KEY") ?? env("SUPABASE_SERVICE_ROLE_KEY"))!;

const http = new PoliteHttp({ minGapMs: MIN_GAP_MS, userAgent: olUserAgent(env("OPEN_LIBRARY_CONTACT")) });
const memoryCache = new MemoryCache(1000);
const cache = new TieredCache(memoryCache, SUPABASE_URL && SERVICE_KEY ? new SupabaseRestCache(SUPABASE_URL, SERVICE_KEY) : undefined);
const ol = new OpenLibrary(http, cache);
const google = new GoogleBooks(http, cache, env("GOOGLE_BOOKS_API_KEY"));

const rest = (path: string, init: RequestInit = {}) =>
  fetch(`${SUPABASE_URL}/rest/v1/${path}`, {
    ...init,
    headers: { ...supabaseAuthHeaders(SERVICE_KEY), "Content-Type": "application/json", ...init.headers },
  });

interface BookRow {
  id: string; title: string; author: string; authors: string[]; grade_bands: CatalogBook["gradeBands"];
  genre: CatalogBook["genre"]; tags: string[]; famous_for: boolean; read_alike_authors: string[];
  ol_work_key: string | null; cover_id: number | null; google_cover: string | null; isbn: string | null; description: string | null;
}

const fromRow = (r: BookRow): CatalogBook => ({
  id: r.id, title: r.title, author: r.author, authors: r.authors, gradeBands: r.grade_bands, genre: r.genre, tags: r.tags,
  ...(r.famous_for && { famousFor: true }),
  ...(r.read_alike_authors.length && { readAlikeAuthors: r.read_alike_authors }),
  ...(r.ol_work_key && { olWorkKey: r.ol_work_key }),
  ...(r.cover_id && { coverId: r.cover_id }),
  ...(r.google_cover && { googleCover: r.google_cover }),
  ...(r.isbn && { isbn: r.isbn }),
  ...(r.description && { description: r.description }),
  review: "approved",
});

const bundledApproved = (bundled as CatalogBook[]).filter((b) => b.review === "approved");
let catalogMemo: { at: number; value: { books: CatalogBook[]; source: "db" | "bundled" } } | undefined;

async function loadCatalog() {
  if (catalogMemo && Date.now() - catalogMemo.at < 5 * 60_000) return catalogMemo.value;
  let value: { books: CatalogBook[]; source: "db" | "bundled" } = { books: bundledApproved, source: "bundled" };
  try {
    const res = await rest("books?review=eq.approved&select=*&order=id");
    if (res.ok) {
      const rows = (await res.json()) as BookRow[];
      if (rows.length) value = { books: rows.map(fromRow), source: "db" };
    }
  } catch {
    /* DB unreachable → bundled catalog */
  }
  catalogMemo = { at: Date.now(), value };
  return value;
}

async function enqueueForReview(d: OlDoc, genre: string) {
  await rest("discovery_queue?on_conflict=ol_work_key", {
    method: "POST",
    headers: { Prefer: "resolution=ignore-duplicates,return=minimal" },
    body: JSON.stringify({
      ol_work_key: d.key, title: d.title, authors: d.author_name ?? [], cover_id: d.cover_i ?? null,
      subjects: (d.subject ?? []).slice(0, 30), genre,
    }),
  });
}

const app = createApp({
  loadCatalog,
  ol,
  google,
  http,
  memoryCache,
  enqueueForReview,
  gameOrigins: (env("GAME_ORIGIN") ?? "http://localhost:5173").split(",").map((s) => s.trim()),
  grownupKey: env("GROWNUP_KEY"),
  liveDiscovery: env("LIVE_DISCOVERY") === "true",
  publicBase: `${SUPABASE_URL}/functions/v1/api`,
});

Deno.serve(app);
