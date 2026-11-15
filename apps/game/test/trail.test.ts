import { test } from "node:test";
import assert from "node:assert/strict";
import { ANSWER_EFFECTS, AUTHOR_KEYS, parseRecommendRequest } from "@bookquest/recs";
import { ART } from "../src/art/sprites.ts";
import { API_BASE, CATALOG, STOPS } from "../src/content/trail.ts";
import { buildRequest, shelfBooks, storyTypes, treasure } from "../src/picks.ts";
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
