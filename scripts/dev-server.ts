// Local dev without Deno/Docker: serves the quiz and the same API handler the Edge Function uses.
//   npm run dev     → http://localhost:5173/?api=http://localhost:5173/api
// Uses data/catalog.json (approved books only), an in-memory cache, and real Open Library calls.
import { createServer } from "node:http";
import { readFileSync } from "node:fs";
import type { CatalogBook } from "../packages/recs/src/index.ts";
import { GoogleBooks, MIN_GAP_MS, OpenLibrary, olUserAgent } from "../supabase/functions/_shared/books.ts";
import { MemoryCache } from "../supabase/functions/_shared/cache.ts";
import { PoliteHttp } from "../supabase/functions/_shared/http.ts";
import { createApp } from "../supabase/functions/api/app.ts";

const PORT = Number(process.env.PORT ?? 5173);
const ORIGIN = `http://localhost:${PORT}`;
const books = (JSON.parse(readFileSync("data/catalog.json", "utf8")) as CatalogBook[]).filter((b) => b.review === "approved");

const http = new PoliteHttp({ minGapMs: MIN_GAP_MS, userAgent: olUserAgent(process.env.OPEN_LIBRARY_CONTACT) });
const memoryCache = new MemoryCache(1000);
const queued: string[] = [];
const app = createApp({
  loadCatalog: () => Promise.resolve({ books, source: "bundled" }),
  ol: new OpenLibrary(http, memoryCache),
  google: new GoogleBooks(http, memoryCache, process.env.GOOGLE_BOOKS_API_KEY || undefined),
  http,
  memoryCache,
  enqueueForReview: (d) => (queued.push(d.title), console.log(`  queued for review: ${d.title}`), Promise.resolve()),
  gameOrigins: [ORIGIN],
  grownupKey: process.env.GROWNUP_KEY || "dev",
  liveDiscovery: process.env.LIVE_DISCOVERY === "true",
  publicBase: `${ORIGIN}/api`,
});

createServer(async (req, res) => {
  const url = new URL(req.url ?? "/", ORIGIN);
  if (url.pathname === "/" || url.pathname === "/index.html") {
    res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
    res.end(readFileSync("prototype/index.html"));
    return;
  }
  if (!url.pathname.startsWith("/api")) {
    res.writeHead(404).end();
    return;
  }
  const chunks: Buffer[] = [];
  for await (const c of req) chunks.push(c as Buffer);
  const headers = new Headers();
  for (const [k, v] of Object.entries(req.headers)) if (typeof v === "string") headers.set(k, v);
  const request = new Request(url, {
    method: req.method,
    headers,
    body: req.method === "GET" || req.method === "HEAD" ? undefined : Buffer.concat(chunks),
  });
  const response = await app(request);
  res.writeHead(response.status, Object.fromEntries(response.headers));
  res.end(Buffer.from(await response.arrayBuffer()));
}).listen(PORT, () => {
  console.log(`Book Quest dev server: ${ORIGIN}/?api=${ORIGIN}/api`);
  console.log(`  ${books.length} approved books · live discovery ${process.env.LIVE_DISCOVERY === "true" ? "ON" : "off"}`);
});
