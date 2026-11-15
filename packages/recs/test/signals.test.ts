import { test } from "node:test";
import assert from "node:assert/strict";
import { eventsToProfile, parseRecommendRequest, type ContentTags, type GameEvent } from "../src/index.ts";

const ZONES: Record<string, Record<string, number>> = {
  dragon_mountain: { fantasy: 1, dragons: 1 },
  mystery_swamp: { mystery: 1, spooky: 0.5 },
};
const OPTIONS: Record<string, Record<string, number>> = {
  dragon: { dragons: 0.75, fantasy: 0.5 },
  puzzle: { mystery: 1 },
};
const content: ContentTags = {
  zone: (id) => ZONES[id],
  npc: () => undefined,
  item: () => undefined,
  option: (id) => OPTIONS[id],
  character: (id) => (id === "rex" ? { royal: 1, fantasy: 0.5 } : undefined),
  quest: () => undefined,
};

let n = 0;
function ev(type: GameEvent["type"], extra: Partial<GameEvent> = {}, payload: GameEvent["payload"] = {}): GameEvent {
  n++;
  return { event_id: `e${n}`, v: 1, session_id: "s1", chapter: 1, type, ts: `2026-11-14T10:00:${String(n).padStart(2, "0")}Z`, payload, ...extra };
}

test("dialogue choice outweighs walking through a zone", () => {
  const p = eventsToProfile(
    [
      ev("zone_enter", { zone_id: "dragon_mountain" }),
      ev("zone_enter", { zone_id: "mystery_swamp" }),
      ev("dialogue_choice", { zone_id: "mystery_swamp" }, { option_id: "puzzle", options_shown: ["puzzle", "dragon"] }),
    ],
    content,
  );
  assert.equal(p.topGenres[0], "mystery");
});

test("dwell time is log-scaled and capped", () => {
  const short = eventsToProfile([ev("zone_exit", { zone_id: "dragon_mountain" }, { active_ms: 60_000 })], content).weights.fantasy!;
  const long = eventsToProfile([ev("zone_exit", { zone_id: "dragon_mountain" }, { active_ms: 10 * 60_000 })], content).weights.fantasy!;
  const afk = eventsToProfile([ev("zone_exit", { zone_id: "dragon_mountain" }, { active_ms: 300 * 60_000 })], content).weights.fantasy!;
  assert.ok(long > short);
  assert.equal(afk, long, "capped at 10 minutes");
});

test("zone entries count only for the first 3 visits", () => {
  const visits = (k: number) =>
    eventsToProfile(Array.from({ length: k }, () => ev("zone_enter", { zone_id: "dragon_mountain" })), content).weights;
  // raw grows to 3 visits then stops, while exposure keeps growing → weight falls after 3
  assert.ok(visits(3).dragons! > visits(1).dragons!);
  assert.ok(visits(8).dragons! < visits(3).dragons!);
});

test("older sessions decay", () => {
  const old = ev("dialogue_choice", { session_id: "s0", ts: "2026-11-01T00:00:00Z" }, { option_id: "dragon", options_shown: ["dragon"] });
  const later = Array.from({ length: 6 }, (_, i) => ev("npc_talk", { session_id: `s${i + 1}`, ts: `2026-11-0${i + 2}T00:00:00Z` }, { npc_id: "x" }));
  const fresh = eventsToProfile([{ ...old, session_id: "only" }], content).weights.dragons!;
  const decayed = eventsToProfile([old, ...later], content).weights.dragons!;
  assert.ok(Math.abs(decayed - fresh / 2) < 0.02, `${decayed} ≈ ${fresh}/2`);
});

test("output weights are accepted by POST /recommend validation", () => {
  const p = eventsToProfile(
    [ev("character_pick", {}, { character_id: "rex" }), ev("dialogue_choice", {}, { option_id: "dragon", options_shown: ["dragon", "puzzle"] })],
    content,
  );
  assert.ok(parseRecommendRequest({ grade: "2-3", weights: p.weights }).ok);
});
