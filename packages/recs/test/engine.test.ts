import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { recommend, parseRecommendRequest } from "../src/index.ts";
import type { CatalogBook, Genre, GradeBand } from "../src/index.ts";

function book(id: string, genre: Genre, gradeBands: GradeBand[], extra: Partial<CatalogBook> = {}): CatalogBook {
  const author = extra.author ?? `Author ${id}`;
  return { id, title: `Title ${id}`, author, authors: [author], gradeBands, genre, tags: [], ...extra };
}

const SEED = JSON.parse(readFileSync(new URL("../../../data/catalog.seed.json", import.meta.url), "utf8")) as CatalogBook[];

// ---------- grade filter ----------
test("never returns a book two grade bands away", () => {
  const cat = [book("far", "funny", ["4-5"]), book("near", "funny", ["2-3"]), book("exact", "funny", ["K-1"])];
  const ids = recommend({ grade: "K-1", pageSize: 12 }, cat).books.map((b) => b.id);
  assert.ok(!ids.includes("far"));
  assert.deepEqual(ids.sort(), ["exact", "near"]);
});

test("exact grade band ranks above one band away, all else equal", () => {
  const cat = [book("adjacent", "funny", ["4-5"]), book("exact", "funny", ["2-3"])];
  const ids = recommend({ grade: "2-3" }, cat).books.map((b) => b.id);
  assert.deepEqual(ids, ["exact", "adjacent"]);
});

test("real catalog: every K-1 pick lists K-1 or 2-3", () => {
  for (let page = 0; page < 5; page++) {
    for (const b of recommend({ grade: "K-1", answers: ["laugh"], page }, SEED).books) {
      assert.ok(b.gradeBands.includes("K-1") || b.gradeBands.includes("2-3"), b.title);
    }
  }
});

// ---------- favorite authors ----------
test("favorite author: their other books and read-alikes rise to the top", () => {
  const cat = [
    book("other", "fantasy", ["2-3"]),
    book("by-fav", "funny", ["2-3"], { author: "Dav Pilkey" }),
    book("alike", "real", ["2-3"], { readAlikeAuthors: ["Dav Pilkey"] }),
  ];
  const res = recommend({ grade: "2-3", answers: ["royals"], favoriteAuthors: ["Dav Pilkey"] }, cat);
  assert.deepEqual(res.books.slice(0, 2).map((b) => b.id), ["by-fav", "alike"]);
  assert.equal(res.books[0].reason, "More from Dav Pilkey, an author you already like");
  assert.equal(res.books[1].reason, "Because you liked Dav Pilkey");
});

test("favorite author: their most famous book is skipped", () => {
  const ids = recommend({ grade: "2-3", favoriteAuthors: ["Dav Pilkey"], pageSize: 12 }, SEED).books.map((b) => b.id);
  assert.ok(!ids.includes("dog-man"), "Dog Man is Pilkey's flagship");
  assert.ok(ids.includes("cat-kid-comic-club"));
});

test("author names match regardless of case and spacing", () => {
  const cat = [book("a", "funny", ["2-3"], { author: "Mo Willems" }), book("b", "fantasy", ["2-3"])];
  assert.equal(recommend({ grade: "2-3", favoriteAuthors: ["mo  WILLEMS"] }, cat).books[0].id, "a");
});

// ---------- variety ----------
test("a page of 3 never has 3 books of the same genre when others exist", () => {
  const cat = [
    book("f1", "fantasy", ["2-3"]), book("f2", "fantasy", ["2-3"]), book("f3", "fantasy", ["2-3"]),
    book("f4", "fantasy", ["2-3"]), book("m1", "mystery", ["2-3"]),
  ];
  const res = recommend({ grade: "2-3", weights: { fantasy: 10 } }, cat);
  assert.ok(new Set(res.books.map((b) => b.genre)).size >= 2);
});

test("real catalog: first 3 pages each mix genres", () => {
  for (const answers of [["laugh"], ["spooky", "strange"], ["dragon", "royals", "adventure"]]) {
    for (let page = 0; page < 3; page++) {
      const res = recommend({ grade: "2-3", answers, page }, SEED);
      assert.ok(new Set(res.books.map((b) => b.genre)).size >= 2, `${answers} page ${page}`);
    }
  }
});

// ---------- ratings ----------
test("thumbs up boosts same genre, tags and author; rated books never reappear", () => {
  const cat = [
    book("rated", "mystery", ["2-3"], { author: "Ron Roy", tags: ["city"] }),
    book("same-author", "adventure", ["2-3"], { author: "Ron Roy" }),
    book("same-genre", "mystery", ["2-3"]),
    book("unrelated", "sports", ["2-3"]),
  ];
  const before = recommend({ grade: "2-3", pageSize: 12 }, cat);
  const after = recommend({ grade: "2-3", pageSize: 12, ratings: [{ bookId: "rated", value: "up" }] }, cat);
  const score = (r: typeof before, id: string) => r.books.find((b) => b.id === id)!.score;
  assert.ok(!after.books.some((b) => b.id === "rated"));
  assert.ok(score(after, "same-author") > score(before, "same-author"));
  assert.ok(score(after, "same-genre") > score(before, "same-genre"));
  assert.equal(score(after, "unrelated"), score(before, "unrelated"));
  assert.equal(after.books.find((b) => b.id === "same-author")!.reason, "Because you liked Title rated");
});

test("thumbs down lowers same genre and author", () => {
  const cat = [
    book("rated", "spooky", ["2-3"], { author: "R. L. Stine" }),
    book("same-author", "funny", ["2-3"], { author: "R. L. Stine" }),
    book("same-genre", "spooky", ["2-3"]),
  ];
  const before = recommend({ grade: "2-3", pageSize: 12 }, cat);
  const after = recommend({ grade: "2-3", pageSize: 12, ratings: [{ bookId: "rated", value: "down" }] }, cat);
  const score = (r: typeof before, id: string) => r.books.find((b) => b.id === id)!.score;
  assert.ok(score(after, "same-author") < score(before, "same-author"));
  assert.ok(score(after, "same-genre") < score(before, "same-genre"));
});

test("ratings for discovery books (not in catalog) use the fields the client sends", () => {
  const cat = [book("m", "mystery", ["2-3"]), book("s", "sports", ["2-3"])];
  const res = recommend(
    { grade: "2-3", ratings: [{ bookId: "ol:OL1W", value: "up", title: "Some Mystery", genre: "mystery" }] },
    cat,
  );
  assert.equal(res.books[0].id, "m");
  assert.equal(res.books[0].reason, "Because you liked Some Mystery");
});

test("books already read never appear", () => {
  const ids = recommend({ grade: "2-3", booksRead: ["charlottes-web"], pageSize: 12, answers: ["animals"] }, SEED).books.map((b) => b.id);
  assert.ok(!ids.includes("charlottes-web"));
});

// ---------- paging, reasons, determinism ----------
test("page 2 never repeats page 1, and hasMore turns false at the end", () => {
  const req = { grade: "2-3" as const, answers: ["laugh"] };
  const seen = new Set<string>();
  let page = 0;
  for (; page < 50; page++) {
    const res = recommend({ ...req, page }, SEED);
    for (const b of res.books) {
      assert.ok(!seen.has(b.id), `repeat ${b.id} on page ${page}`);
      seen.add(b.id);
    }
    if (!res.hasMore) break;
  }
  assert.ok(page < 50);
});

test("every pick has a kid-language reason", () => {
  const res = recommend({ grade: "4-5", answers: ["rex", "mountains", "royals", "dragon", "cake", "adventure"], pageSize: 12 }, SEED);
  for (const b of res.books) assert.match(b.reason, /^(Because you|More from|A favorite)/);
  assert.match(res.books[0].reason, /Because you picked “/);
});

test("same input gives the same output", () => {
  const req = { grade: "2-3" as const, answers: ["juno", "forest", "animals", "party", "cake", "laugh"], favoriteAuthors: ["Mo Willems"] };
  assert.deepEqual(recommend(req, SEED), recommend(req, SEED));
});

test("storyTypes returns the top 3 genres", () => {
  const res = recommend({ grade: "2-3", answers: ["spooky", "strange", "puzzle"] }, SEED);
  assert.equal(res.storyTypes.length, 3);
  assert.deepEqual(res.storyTypes.slice(0, 2).sort(), ["mystery", "spooky"]);
});

test("needsDiscovery when the catalog runs out", () => {
  const res = recommend({ grade: "K-1" }, [book("only", "funny", ["K-1"])]);
  assert.equal(res.books.length, 1);
  assert.equal(res.needsDiscovery, true);
});

// ---------- validation (COPPA: allow-list only) ----------
test("validation accepts the prototype's answers and author keys", () => {
  const r = parseRecommendRequest({ grade: 1, answers: ["pip", "beach", "kids", "race", "pizza", "laugh"], favoriteAuthors: ["pilkey"] });
  assert.ok(r.ok);
  if (r.ok) {
    assert.equal(r.value.grade, "2-3");
    assert.deepEqual(r.value.favoriteAuthors, ["Dav Pilkey"]);
  }
  const none = parseRecommendRequest({ grade: "K-1", favoriteAuthors: ["none"] });
  assert.ok(none.ok && none.value.favoriteAuthors!.length === 0);
});

test("validation rejects unknown fields, free text and bad values", () => {
  const bad: unknown[] = [
    null,
    { grade: "7" },
    { grade: "2-3", name: "Sam" },
    { grade: "2-3", answers: ["my name is Sam"] },
    { grade: "2-3", weights: { "hi there": 1 } },
    { grade: "2-3", weights: { funny: 1e9 } },
    { grade: "2-3", ratings: [{ bookId: "x", value: "meh" }] },
    { grade: "2-3", ratings: [{ bookId: "x", value: "up", comment: "loved it" }] },
    { grade: "2-3", favoriteAuthors: ["<script>"] },
    { grade: "2-3", page: -1 },
  ];
  for (const b of bad) assert.equal(parseRecommendRequest(b).ok, false, JSON.stringify(b));
});
