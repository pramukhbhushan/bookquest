import { test } from "node:test";
import assert from "node:assert/strict";
import { buildMap, allReachable } from "../src/world/buildMap.ts";
import { ITEMS, MAP_H, MAP_W, NPCS, START, ZONES, inRect, optionTags, zoneAt, type Pt } from "../src/content/world.ts";
import { WALKABLE } from "../src/art/tiles.ts";
import { ANSWER_EFFECTS } from "@bookquest/recs";

function distances(blocked: boolean[][]) {
  const d = new Map<string, number>([[`${START[0]},${START[1]}`, 0]]);
  const q: Pt[] = [START];
  while (q.length) {
    const [x, y] = q.shift()!;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, ny = y + dy, k = `${nx},${ny}`;
      if (nx < 0 || ny < 0 || nx >= MAP_W || ny >= MAP_H || d.has(k) || blocked[ny][nx]) continue;
      d.set(k, d.get(`${x},${y}`)! + 1);
      q.push([nx, ny]);
    }
  }
  return d;
}

test("map is deterministic and the right size", () => {
  const a = buildMap(), b = buildMap();
  assert.deepEqual(a.tiles, b.tiles);
  assert.equal(a.tiles.length, MAP_H);
  assert.equal(a.tiles[0].length, MAP_W);
});

test("every NPC, item and the library door is reachable from the start", () => {
  const m = buildMap();
  assert.ok(allReachable(m.blocked));
  assert.ok(WALKABLE.has(m.tiles[START[1]][START[0]]));
});

test("items and NPCs sit inside their zones", () => {
  for (const i of ITEMS) assert.equal(zoneAt(...i.at), i.zone, i.id);
  for (const n of NPCS) assert.equal(zoneAt(...n.at), n.zone, n.id);
});

test("zones are a similar walk from the start (fair exposure)", () => {
  const d = distances(buildMap().blocked);
  const entry = ZONES.map((z) => {
    let best = Infinity;
    for (const [k, v] of d) { const [x, y] = k.split(",").map(Number); if (inRect(z.rect, x, y)) best = Math.min(best, v); }
    return [z.id, best] as const;
  });
  const vals = entry.map(([, v]) => v);
  assert.ok(Math.max(...vals) - Math.min(...vals) <= 8, JSON.stringify(entry));
});

test("every NPC option has prototype quiz weights", () => {
  for (const n of NPCS) for (const o of n.options) {
    assert.ok(Object.hasOwn(ANSWER_EFFECTS, o), `${n.id}: ${o}`);
    assert.ok(Math.max(...Object.values(optionTags(o)!)) === 1);
  }
});
