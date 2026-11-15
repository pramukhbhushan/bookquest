import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { openChest, recommend, type CatalogBook, type PastChest } from "../src/index.ts";

const SEED = (JSON.parse(readFileSync(new URL("../../../data/catalog.seed.json", import.meta.url), "utf8")) as CatalogBook[]).filter(
  (b) => b.review === "approved",
);
const dragonKid = { grade: "2-3" as const, weights: { fantasy: 8, dragons: 6, adventure: 3 } };

test("chest has golden, friend and mystery slots with 3 different books and authors", () => {
  const loot = openChest(dragonKid, SEED);
  assert.deepEqual(loot.map((l) => l.slot), ["golden", "friend", "mystery"]);
  assert.equal(new Set(loot.map((l) => l.book.id)).size, 3);
  assert.equal(new Set(loot.map((l) => l.book.author)).size, 3);
});

test("golden is the top match", () => {
  const golden = openChest(dragonKid, SEED)[0].book;
  assert.equal(golden.genre, "fantasy");
  assert.equal(golden.id, recommend({ ...dragonKid, pageSize: 1 }, SEED).books[0].id);
});

test("friend's pick comes from a favorite author or read-alike", () => {
  const loot = openChest({ ...dragonKid, favoriteAuthors: ["Dav Pilkey"] }, SEED);
  const friend = loot.find((l) => l.slot === "friend")!.book;
  const b = SEED.find((x) => x.id === friend.id)!;
  assert.ok(b.authors.includes("Dav Pilkey") || (b.readAlikeAuthors ?? []).includes("Dav Pilkey"), friend.title);
  assert.ok(!["dog-man"].includes(friend.id), "famous book skipped");
});

test("mystery egg explores a genre the kid shows little interest in", () => {
  const loot = openChest(dragonKid, SEED);
  const m = loot.find((l) => l.slot === "mystery")!.book;
  assert.ok(!["fantasy", "adventure"].includes(m.genre), m.genre);
  assert.match(m.reason, /^A new kind of story to try/);
});

test("books from the last 3 chests are not repeated, and mystery genres rotate", () => {
  const history: PastChest[] = [];
  const seenMystery: string[] = [];
  for (let i = 0; i < 3; i++) {
    const loot = openChest(dragonKid, SEED, { history });
    for (const l of loot) for (const h of history) assert.ok(!h.bookIds.includes(l.book.id), `chest ${i} repeats ${l.book.id}`);
    seenMystery.push(loot[2].book.genre);
    history.push({ bookIds: loot.map((l) => l.book.id), genres: loot.map((l) => l.book.genre) });
  }
  assert.equal(new Set(seenMystery).size, 3, `mystery genres: ${seenMystery}`);
});

test("reroll: excluded books are replaced", () => {
  const first = openChest(dragonKid, SEED);
  const again = openChest(dragonKid, SEED, { exclude: [first[0].book.id] });
  assert.notEqual(again[0].book.id, first[0].book.id);
});

test("gameplay hints become kid-language reasons", () => {
  const loot = openChest({ ...dragonKid, hints: [{ phrase: "explored Dragon Mountain", weights: { dragons: 1, fantasy: 1 } }] }, SEED);
  assert.equal(loot[0].book.reason, "Because you explored Dragon Mountain");
});

test("golden follows the kid's answers; favorite authors go to the friend slot", () => {
  const loot = openChest({ grade: "2-3", answers: ["juno", "forest", "animals", "dragon", "cake", "laugh"], favoriteAuthors: ["Mo Willems"] }, SEED);
  assert.match(loot[0].book.reason, /^Because you picked/);
  assert.match(loot[1].book.reason, /Mo Willems/);
});
