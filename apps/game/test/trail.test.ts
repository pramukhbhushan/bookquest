import { test } from "node:test";
import assert from "node:assert/strict";
import { ANSWER_EFFECTS, AUTHOR_KEYS, parseRecommendRequest } from "@bookquest/recs";
import { ART } from "../src/art/sprites.ts";
import { API_BASE, CATALOG, STOPS } from "../src/content/trail.ts";
import { buildRequest, INTEREST, libraryShelves, shelfBooks, storyTypes, treasure } from "../src/picks.ts";
import { newSave, type SaveData } from "../src/systems/save.ts";
import { buildTrail, SEG_W } from "../src/world/trail.ts";

function finishedSave(extra: Partial<SaveData> = {}): SaveData {
  const s = newSave();
  s.character = "rex";
  s.grade = 1;
  s.answers = { hero: "rex", grade: "grade1", place: "mountains", who: "royals", start: "dragon", snack: "cake", feel: "adventure", author: "osborne" };
  return { ...s, ...extra };
}

test("the trail asks the prototype's 8 questions", () => {
  assert.equal(STOPS.length, 8);
  assert.deepEqual(STOPS.map((s) => s.kind), ["character", "grade", "answer", "answer", "answer", "answer", "answer", "author"]);
  for (const s of STOPS) {
    for (const o of s.options) assert.ok(ART[o.id], `${s.id}: no picture for ${o.id}`);
    if (s.kind === "answer" || s.kind === "character") for (const o of s.options) assert.ok(Object.hasOwn(ANSWER_EFFECTS, o.id), o.id);
    if (s.kind === "author") for (const o of s.options) assert.ok(o.id === "none" || AUTHOR_KEYS[o.id], o.id);
  }
});

test("about 2 minutes: walking takes under 15 seconds in total", () => {
  const L = buildTrail();
  const tiles = L.chestX - L.startX;
  assert.ok(tiles / 9 < 15, `${tiles} tiles at 9 tiles/s`);
  for (let i = 1; i < L.stopX.length; i++) assert.ok(L.stopX[i] >= L.stopX[i - 1]);
  assert.ok(L.chestX > L.stopX[L.stopX.length - 1]);
  assert.equal(L.tiles[0].length, L.width);
  for (const n of L.npcAt) if (n) assert.ok(n.x < L.width && n.y > 0);
  assert.ok(L.segThemes.length * SEG_W === L.width);
});

test("a finished quest makes a valid request and a 3-book chest", () => {
  const save = finishedSave();
  const req = buildRequest(save);
  assert.deepEqual(req.favoriteAuthors, ["Mary Pope Osborne"]);
  assert.equal(req.grade, "2-3");
  assert.ok(parseRecommendRequest(req).ok, "same request is valid for the server API too");
  const loot = treasure(save);
  assert.deepEqual(loot.map((l) => l.slot), ["golden", "friend", "mystery"]);
  for (const l of loot) {
    assert.ok(!l.book.coverUrl || l.book.coverUrl.startsWith(API_BASE), "covers only from our own API");
    assert.ok(l.book.reason.length > 0);
  }
  assert.ok(CATALOG.every((b) => b.review === "approved"));
});

test("saved, rated and loved books never come back; loved books steer picks", () => {
  const first = treasure(finishedSave());
  const save = finishedSave({ backpack: [first[0].book.id], favorites: ["smile"], ratings: { [first[1].book.id]: "down" } });
  const ids = treasure(save).map((l) => l.book.id);
  assert.ok(!ids.includes(first[0].book.id));
  assert.ok(!ids.includes(first[1].book.id));
  assert.ok(!ids.includes("smile"));
});

test("story types reflect the answers", () => {
  assert.ok(storyTypes(finishedSave()).includes("fantasy"));
});

test("'books I love' shelf shows covers for the kid's grade", () => {
  const shelf = shelfBooks(finishedSave());
  assert.ok(shelf.length >= 6);
  assert.ok(shelf.every((b) => b.gradeBands.includes("2-3") && b.coverId));
});

test("⭐ library picks steer the next quest (capped so answers still matter)", () => {
  const spooky = CATALOG.filter((b) => b.genre === "spooky" && b.gradeBands.includes("2-3")).map((b) => b.id);
  assert.ok(spooky.length >= 2);
  const base = buildRequest(finishedSave());
  assert.equal(base.weights, undefined);
  const req = buildRequest(finishedSave({ backpack: spooky }));
  assert.ok((req.weights?.spooky ?? 0) > 0);
  assert.ok(Object.values(req.weights!).every((v) => v <= INTEREST.cap));
  assert.ok(storyTypes(finishedSave({ backpack: [...spooky, ...spooky] })).includes("spooky"));
  for (const l of treasure(finishedSave({ backpack: spooky }))) assert.ok(!spooky.includes(l.book.id), "starred books are not re-recommended");
});

test("library: 'Picked for you' first, then shelves by the kid's story types", () => {
  const save = finishedSave();
  const loot = treasure(save);
  save.chests.push({ bookIds: loot.map((l) => l.book.id), genres: loot.map((l) => l.book.genre) });
  const starred = CATALOG.find((b) => b.gradeBands.includes("2-3") && !loot.some((l) => l.book.id === b.id))!.id;
  save.backpack.push(starred);
  const shelves = libraryShelves(save);
  assert.equal(shelves[0].id, "for-you");
  assert.ok(shelves[0].books.length > 0 && shelves[0].books.length <= 10);
  for (const { book } of shelves[0].books) {
    assert.ok(!save.chests[0].bookIds.includes(book.id), "for-you skips books just shown in the chest");
    assert.ok(!save.backpack.includes(book.id));
  }
  const top = storyTypes(save);
  assert.equal(shelves[1].genre, top[0]);
  for (const sh of shelves.slice(1)) for (const { book } of sh.books) {
    assert.equal(book.genre, sh.genre);
    assert.ok(book.gradeBands.includes("2-3"));
  }
  assert.ok(shelves.slice(1).some((sh) => sh.books.some((b) => b.book.id === starred)), "starred books stay on their shelf");
  const all = shelves.flatMap((sh) => sh.books);
  assert.ok(all.every((b) => b.reason.length > 0));
});
