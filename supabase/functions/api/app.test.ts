import { test } from "node:test";
import assert from "node:assert/strict";
import type { CatalogBook } from "../../../packages/recs/src/index.ts";
import { GoogleBooks, OpenLibrary } from "../_shared/books.ts";
import { MemoryCache } from "../_shared/cache.ts";
import { PoliteHttp, type FetchFn } from "../_shared/http.ts";
import { createApp, type AppDeps } from "./app.ts";

const CATALOG: CatalogBook[] = [
  { id: "dog-man", title: "Dog Man", author: "Dav Pilkey", authors: ["Dav Pilkey"], gradeBands: ["2-3", "4-5"], genre: "funny", tags: ["hero"], famousFor: true, coverId: 111 },
  { id: "cat-kid", title: "Cat Kid Comic Club", author: "Dav Pilkey", authors: ["Dav Pilkey"], gradeBands: ["2-3"], genre: "funny", tags: ["animals"], coverId: 222 },
  { id: "bad-guys", title: "The Bad Guys", author: "Aaron Blabey", authors: ["Aaron Blabey"], gradeBands: ["2-3"], genre: "funny", tags: ["animals"], readAlikeAuthors: ["Dav Pilkey"] },
  { id: "a-to-z", title: "A to Z Mysteries", author: "Ron Roy", authors: ["Ron Roy"], gradeBands: ["2-3"], genre: "mystery", tags: [] },
  { id: "kicks", title: "The Kicks", author: "Alex Morgan", authors: ["Alex Morgan"], gradeBands: ["4-5"], genre: "sports", tags: [] },
];

function makeApp(opts: { olDown?: boolean; live?: boolean; fetchLog?: string[] } = {}) {
  const fetchFn: FetchFn = (url) => {
    opts.fetchLog?.push(url);
    if (opts.olDown) return Promise.reject(new TypeError("network down"));
    if (url.includes("covers.openlibrary.org")) return Promise.resolve(new Response("IMG", { headers: { "content-type": "image/jpeg" } }));
    return Promise.resolve(new Response(JSON.stringify({ docs: [
      { key: "/works/OL9W", title: "Live Kid Book", author_name: ["Someone"], cover_i: 9, subject: ["Juvenile fiction"] },
    ] })));
  };
  const http = new PoliteHttp({ fetch: fetchFn, sleep: () => Promise.resolve() });
  const memoryCache = new MemoryCache();
  const queued: string[] = [];
  const deps: AppDeps = {
    loadCatalog: () => Promise.resolve({ books: CATALOG, source: "bundled" }),
    ol: new OpenLibrary(http, memoryCache),
    google: new GoogleBooks(http, memoryCache),
    http,
    memoryCache,
    enqueueForReview: (d) => (queued.push(d.title), Promise.resolve()),
    gameOrigins: ["https://game.example"],
    grownupKey: "secret",
    liveDiscovery: opts.live ?? false,
    publicBase: "https://x.supabase.co/functions/v1/api",
    rateLimitPerMinute: 5,
  };
  return { app: createApp(deps), queued };
}

const post = (body: unknown, headers: Record<string, string> = {}) =>
  new Request("https://x.supabase.co/api/recommend", { method: "POST", body: JSON.stringify(body), headers: { origin: "https://game.example", ...headers } });

test("POST /recommend returns books with proxied covers and reasons", async () => {
  const { app } = makeApp();
  const res = await app(post({ grade: "2-3", answers: ["laugh"], favoriteAuthors: ["pilkey"] }));
  assert.equal(res.status, 200);
  assert.equal(res.headers.get("access-control-allow-origin"), "https://game.example");
  const body = await res.json();
  const ids = body.books.map((b: { id: string }) => b.id);
  assert.ok(!ids.includes("dog-man"), "flagship skipped");
  assert.equal(body.books[0].id, "cat-kid");
  assert.equal(body.books[0].coverUrl, "https://x.supabase.co/functions/v1/api/cover?book=cat-kid");
  for (const b of body.books) {
    assert.ok(b.reason);
    assert.ok(!b.coverUrl || b.coverUrl.startsWith("https://x.supabase.co/"), "covers never point at third parties");
  }
});

test("POST /recommend rejects free text and unknown fields", async () => {
  const { app } = makeApp();
  assert.equal((await app(post({ grade: "2-3", name: "Sam" }))).status, 400);
  assert.equal((await app(post({ grade: "2-3", answers: ["hello"] }))).status, 400);
});

test("live discovery off: weak matches queue for review but never reach kids", async () => {
  const { app, queued } = makeApp({ live: false });
  const body = await (await app(post({ grade: "4-5", pageSize: 3 }))).json();
  assert.ok(body.books.every((b: { source: string }) => b.source === "catalog"));
  assert.deepEqual(queued, ["Live Kid Book"]);
});

test("live discovery on: a 'New discovery' fills the empty slot", async () => {
  const { app } = makeApp({ live: true });
  const body = await (await app(post({ grade: "4-5", pageSize: 3 }))).json();
  const d = body.books.find((b: { source: string }) => b.source === "discovery");
  assert.equal(d.reason, "New discovery!");
  assert.equal(d.coverUrl, "https://x.supabase.co/functions/v1/api/cover?olid=9");
});

test("Open Library down: recommendations still work from the catalog", async () => {
  const { app } = makeApp({ olDown: true, live: true });
  const res = await app(post({ grade: "4-5" }));
  assert.equal(res.status, 200);
  assert.ok((await res.json()).books.length > 0);
});

test("GET /books/search is grown-ups only", async () => {
  const { app } = makeApp();
  const u = "https://x.supabase.co/api/books/search?q=dragons";
  assert.equal((await app(new Request(u))).status, 401);
  const ok = await app(new Request(u, { headers: { "x-grownup-key": "secret" } }));
  assert.equal(ok.status, 200);
});

test("GET /cover proxies only known covers", async () => {
  const log: string[] = [];
  const { app } = makeApp({ fetchLog: log });
  const ok = await app(new Request("https://x.supabase.co/api/cover?book=cat-kid"));
  assert.equal(ok.status, 200);
  assert.equal(await ok.text(), "IMG");
  assert.equal(log[0], "https://covers.openlibrary.org/b/id/222-M.jpg");
  assert.equal((await app(new Request("https://x.supabase.co/api/cover?book=nope"))).status, 404);
  assert.equal((await app(new Request("https://x.supabase.co/api/cover?olid=../../etc"))).status, 404);
});

test("GET /authors returns catalog books by that author", async () => {
  const { app } = makeApp();
  const body = await (await app(new Request("https://x.supabase.co/api/authors?name=Dav%20Pilkey"))).json();
  assert.deepEqual(body.books.map((b: { id: string }) => b.id).sort(), ["cat-kid", "dog-man"]);
});

test("GET /health and /catalog", async () => {
  const { app } = makeApp();
  const h = await (await app(new Request("https://x.supabase.co/functions/v1/api/health"))).json();
  assert.equal(h.ok, true);
  assert.equal(h.catalogCount, CATALOG.length);
  const c = await (await app(new Request("https://x.supabase.co/api/catalog"))).json();
  assert.equal(c.books.length, CATALOG.length);
});

test("rate limit returns 429", async () => {
  const { app } = makeApp();
  const h = { "x-forwarded-for": "1.2.3.4" };
  let last = 200;
  for (let i = 0; i < 7; i++) last = (await app(post({ grade: "2-3" }, h))).status;
  assert.equal(last, 429);
});

test("OPTIONS preflight", async () => {
  const { app } = makeApp();
  const res = await app(new Request("https://x.supabase.co/api/recommend", { method: "OPTIONS", headers: { origin: "https://game.example" } }));
  assert.equal(res.status, 204);
});
