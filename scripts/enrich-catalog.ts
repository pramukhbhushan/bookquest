// data/catalog.seed.json (curated by us) → data/catalog.json (seed + covers, descriptions, Open Library IDs)
//
//   npm run catalog:enrich            # calls Open Library (1 req/s) and, if GOOGLE_BOOKS_API_KEY is set, Google Books
//   npm run catalog:build             # --offline: no network; reuses enrichment already in catalog.json
//
// Curated fields (grade bands, genre, tags, review, read-alikes) always come from the seed and are never overwritten.
// API responses are cached in .cache/ so reruns are free.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import type { CatalogBook } from "../packages/recs/src/index.ts";
import { GoogleBooks, MIN_GAP_MS, OpenLibrary, olUserAgent } from "../supabase/functions/_shared/books.ts";
import { MemoryCache, TieredCache, type CacheStore } from "../supabase/functions/_shared/cache.ts";
import { PoliteHttp } from "../supabase/functions/_shared/http.ts";

const SEED = "data/catalog.seed.json";
const OUT = "data/catalog.json";
const offline = process.argv.includes("--offline");

class FileCache implements CacheStore {
  private dir: string;
  constructor(dir: string) {
    this.dir = dir;
    mkdirSync(dir, { recursive: true });
  }
  private file(key: string) {
    return `${this.dir}/${createHash("sha1").update(key).digest("hex")}.json`;
  }
  get(key: string) {
    const f = this.file(key);
    if (!existsSync(f)) return Promise.resolve(undefined);
    const e = JSON.parse(readFileSync(f, "utf8")) as { value: unknown; expiresAt: number };
    return Promise.resolve(e.expiresAt > Date.now() ? e.value : undefined);
  }
  set(key: string, value: unknown, ttlMs: number) {
    writeFileSync(this.file(key), JSON.stringify({ key, value, expiresAt: Date.now() + ttlMs }));
    return Promise.resolve();
  }
}

const seed = JSON.parse(readFileSync(SEED, "utf8")) as CatalogBook[];
const previous = new Map<string, CatalogBook>(
  existsSync(OUT) ? (JSON.parse(readFileSync(OUT, "utf8")) as CatalogBook[]).map((b) => [b.id, b]) : [],
);

const http = new PoliteHttp({ minGapMs: MIN_GAP_MS, userAgent: olUserAgent(process.env.OPEN_LIBRARY_CONTACT) });
const cache = new TieredCache(new MemoryCache(5000), new FileCache(".cache/api"));
const ol = new OpenLibrary(http, cache);
const google = new GoogleBooks(http, cache, process.env.GOOGLE_BOOKS_API_KEY || undefined);
if (!offline && !process.env.OPEN_LIBRARY_CONTACT) console.warn("! OPEN_LIBRARY_CONTACT is not set (Open Library asks for a contact in the User-Agent)");
if (!offline && !google.enabled) console.warn("! GOOGLE_BOOKS_API_KEY not set: skipping Google Books gap-filling");

const ENRICHED = ["olWorkKey", "coverId", "googleCover", "isbn", "description"] as const;
const report = { matched: 0, noMatch: [] as string[], noCover: [] as string[], noDescription: [] as string[], errors: [] as string[] };
const out: CatalogBook[] = [];

for (const [i, s] of seed.entries()) {
  const book: CatalogBook = { ...s };
  const prev = previous.get(s.id);
  for (const k of ENRICHED) if (book[k] === undefined && prev?.[k] !== undefined) (book as Record<string, unknown>)[k] = prev[k];

  if (!offline) {
    process.stdout.write(`\r[${i + 1}/${seed.length}] ${s.title.slice(0, 50).padEnd(50)}`);
    try {
      if (!book.olWorkKey || !book.coverId) {
        // "Series: Title" books are often indexed under the short title; `searchTitle` overrides both.
        const tries = [s.searchTitle, s.title, s.title.split(/:\s*/)[1], s.title.split(":")[0]].filter((t, k, a): t is string => !!t && a.indexOf(t) === k);
        let doc;
        for (const t of tries) if ((doc = await ol.findWork(t, s.authors[0]))) break;
        if (doc) {
          book.olWorkKey ??= doc.key;
          if (doc.cover_i) book.coverId ??= doc.cover_i;
          if (doc.isbn?.length) book.isbn ??= doc.isbn.find((x) => x.length === 13) ?? doc.isbn[0];
        }
      }
      if (book.olWorkKey && !book.description) {
        const d = await ol.description(book.olWorkKey);
        if (d) book.description = d.replace(/\r\n/g, "\n").split(/\n-{3,}|\n\n\(\[source\]|\n\nContains:/)[0].trim().slice(0, 1200);
      }
      if ((!book.coverId || !book.description) && google.enabled) {
        const v = await google.lookup(s.title, s.authors[0], book.isbn);
        if (v) {
          if (!book.coverId) book.googleCover ??= GoogleBooks.coverUrl(v);
          if (!book.description && v.volumeInfo?.description) book.description = v.volumeInfo.description.slice(0, 1200);
        }
      }
    } catch (e) {
      report.errors.push(`${s.title}: ${e instanceof Error ? e.message : e}`);
    }
  }
  if (book.olWorkKey) report.matched++;
  else report.noMatch.push(s.title);
  if (!book.coverId && !book.googleCover) report.noCover.push(s.title);
  if (!book.description) report.noDescription.push(s.title);
  out.push(book);
}

writeFileSync(OUT, JSON.stringify(out, null, 2) + "\n");
const pct = (n: number) => `${Math.round((100 * n) / out.length)}%`;
console.log(`\n\nWrote ${out.length} books to ${OUT}`);
console.log(`  Open Library match: ${report.matched} (${pct(report.matched)})`);
console.log(`  with cover:         ${out.length - report.noCover.length} (${pct(out.length - report.noCover.length)})`);
console.log(`  with description:   ${out.length - report.noDescription.length} (${pct(out.length - report.noDescription.length)})`);
console.log(`  approved:           ${out.filter((b) => b.review === "approved").length}, pending review: ${out.filter((b) => b.review !== "approved").length}`);
for (const [label, list] of [["No match", report.noMatch], ["No cover", report.noCover], ["No description", report.noDescription], ["Errors", report.errors]] as const) {
  if (list.length) console.log(`\n${label}:\n  - ${list.join("\n  - ")}`);
}
