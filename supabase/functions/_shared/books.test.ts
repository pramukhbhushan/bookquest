import { test } from "node:test";
import assert from "node:assert/strict";
import { PoliteHttp, HttpError, type FetchFn } from "./http.ts";
import { MemoryCache, TieredCache, cached } from "./cache.ts";
import { GoogleBooks, isGoogleKidSafe, isKidSubjects, OpenLibrary } from "./books.ts";
import { findDiscoveries } from "./discovery.ts";

const noSleep = { sleep: () => Promise.resolve(), random: () => 0 };
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

function fakeFetch(responses: (Response | Error)[]) {
  const calls: { url: string; init?: RequestInit }[] = [];
  const fn: FetchFn = (url, init) => {
    calls.push({ url, init });
    const r = responses.shift();
    if (!r) throw new Error("no more fake responses");
    return r instanceof Error ? Promise.reject(r) : Promise.resolve(r);
  };
  return { fn, calls };
}

// ---------- http ----------
test("retries on 429 and 5xx, then succeeds", async () => {
  const f = fakeFetch([json({}, 429), json({}, 503), json({ ok: 1 })]);
  const http = new PoliteHttp({ fetch: f.fn, ...noSleep });
  assert.deepEqual(await http.getJson("https://openlibrary.org/x", { retries: 3 }), { ok: 1 });
  assert.equal(f.calls.length, 3);
});

test("retries network errors and gives up after the retry budget", async () => {
  const f = fakeFetch([new TypeError("net"), new TypeError("net"), new TypeError("net")]);
  const http = new PoliteHttp({ fetch: f.fn, ...noSleep });
  await assert.rejects(http.get("https://openlibrary.org/x", { retries: 2 }), TypeError);
  assert.equal(f.calls.length, 3);
});

test("does not retry 404", async () => {
  const f = fakeFetch([json({}, 404)]);
  const http = new PoliteHttp({ fetch: f.fn, ...noSleep });
  await assert.rejects(http.get("https://openlibrary.org/x"), (e: unknown) => e instanceof HttpError && e.status === 404);
  assert.equal(f.calls.length, 1);
});

test("sends the User-Agent and spaces requests to the same host", async () => {
  const waits: number[] = [];
  const f = fakeFetch([json({}), json({})]);
  const http = new PoliteHttp({
    fetch: f.fn,
    userAgent: "BookQuest/0.1 (team@example.org)",
    minGapMs: { "openlibrary.org": 1000 },
    sleep: (ms) => (waits.push(ms), Promise.resolve()),
  });
  await Promise.all([http.get("https://openlibrary.org/a"), http.get("https://openlibrary.org/b")]);
  assert.equal((f.calls[0].init?.headers as Record<string, string>)["User-Agent"], "BookQuest/0.1 (team@example.org)");
  assert.equal(waits.length, 1);
  assert.ok(waits[0] > 900 && waits[0] <= 1000);
});

// ---------- cache ----------
test("cache: second call is served from memory", async () => {
  const cache = new TieredCache(new MemoryCache());
  let loads = 0;
  const load = () => Promise.resolve(++loads);
  await cached(cache, "k", 1000, load);
  assert.equal(await cached(cache, "k", 1000, load), 1);
  assert.equal(loads, 1);
});

test("cache: entries expire", async () => {
  let now = 0;
  const m = new MemoryCache(10, () => now);
  await m.set("k", 1, 100);
  now = 101;
  assert.equal(await m.get("k"), undefined);
});

// ---------- kid filters ----------
test("kid subject filter", () => {
  assert.ok(isKidSubjects(["Dragons", "Juvenile fiction"]));
  assert.ok(isKidSubjects(["Children's stories"]));
  assert.ok(!isKidSubjects(["Dragons", "Fiction"]));
  assert.ok(!isKidSubjects(undefined));
  assert.ok(!isKidSubjects(["Juvenile fiction", "Erotica"]));
});

test("Google maturity filter keeps only NOT_MATURE", () => {
  assert.ok(isGoogleKidSafe({ id: "a", volumeInfo: { maturityRating: "NOT_MATURE" } }));
  assert.ok(!isGoogleKidSafe({ id: "b", volumeInfo: { maturityRating: "MATURE" } }));
  assert.ok(!isGoogleKidSafe({ id: "c", volumeInfo: {} }));
});

test("Google lookup skips MATURE volumes", async () => {
  const f = fakeFetch([json({ items: [{ id: "m", volumeInfo: { maturityRating: "MATURE" } }, { id: "ok", volumeInfo: { maturityRating: "NOT_MATURE" } }] })]);
  const g = new GoogleBooks(new PoliteHttp({ fetch: f.fn, ...noSleep }), new MemoryCache(), "KEY");
  assert.equal((await g.lookup("T", "A"))?.id, "ok");
});

// ---------- discovery ----------
function discoveryDeps(docs: unknown[], googleItems?: unknown[]) {
  const responses = [json({ docs })];
  const f = fakeFetch(responses);
  const http = new PoliteHttp({ fetch: (u, i) => (u.includes("googleapis") ? Promise.resolve(json({ items: googleItems ?? [] })) : f.fn(u, i)), ...noSleep });
  const cache = new MemoryCache();
  const queued: string[] = [];
  return {
    queued,
    deps: {
      ol: new OpenLibrary(http, cache),
      google: new GoogleBooks(http, cache, googleItems ? "KEY" : undefined),
      catalog: [],
      coverUrl: (id: number) => `/cover/${id}`,
      enqueueForReview: (d: { title: string }) => (queued.push(d.title), Promise.resolve()),
    },
  };
}

const kidDoc = { key: "/works/OL1W", title: "Kid Book", author_name: ["A"], cover_i: 5, subject: ["Juvenile fiction"] };
const adultDoc = { key: "/works/OL2W", title: "Adult Book", author_name: ["B"], cover_i: 6, subject: ["Fiction", "Thrillers"] };

test("discovery: off by default → nothing shown to kids, safe candidates queued for review", async () => {
  const { deps, queued } = discoveryDeps([adultDoc, kidDoc]);
  const out = await findDiscoveries(deps, "mystery", "2-3", new Set(), { liveToKids: false });
  assert.deepEqual(out, []);
  assert.deepEqual(queued, ["Kid Book"]);
});

test("discovery: when on, only kid-subject books appear, labeled New discovery", async () => {
  const { deps } = discoveryDeps([adultDoc, kidDoc]);
  const out = await findDiscoveries(deps, "mystery", "2-3", new Set(), { liveToKids: true });
  assert.equal(out.length, 1);
  assert.equal(out[0].title, "Kid Book");
  assert.equal(out[0].reason, "New discovery!");
  assert.equal(out[0].coverUrl, "/cover/5");
});

test("discovery: with a Google key, books Google marks MATURE are dropped", async () => {
  const { deps } = discoveryDeps([kidDoc], [{ id: "x", volumeInfo: { maturityRating: "MATURE" } }]);
  const out = await findDiscoveries(deps, "mystery", "2-3", new Set(), { liveToKids: true });
  assert.deepEqual(out, []);
});
