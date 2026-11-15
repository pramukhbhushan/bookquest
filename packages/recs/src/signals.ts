// Gameplay events → interest weights (plan.md §3.4–3.5).
// v0 (Sprint 2): enough to drive the Story Compass. Sprint 3 tunes it and feeds it into recommend().
import { GENRES, type Genre } from "./taxonomy.ts";
import type { Weights } from "./types.ts";

export const EVENT_TYPES = [
  "character_pick",
  "zone_enter",
  "zone_exit",
  "npc_talk",
  "npc_listen_complete",
  "dialogue_choice",
  "quest_accept",
  "quest_complete",
  "item_pickup",
  "item_inspect",
  "chest_open",
  "book_inspect",
  "book_save",
  "book_reroll",
  "book_rating",
  "favorite_book_pick",
] as const;
export type EventType = (typeof EVENT_TYPES)[number];

/** plan.md §3.4 event schema. All values are IDs from our content files: never free text. */
export interface GameEvent {
  event_id: string;
  v: 1;
  session_id: string;
  chapter: number;
  type: EventType;
  ts: string; // ISO time
  zone_id?: string;
  payload: Record<string, string | number | boolean | string[] | undefined>;
}

/** plan.md §3.5 weights. Tags on content objects are strengths 0..1. */
export const EVENT_WEIGHTS = {
  character_pick: 3.0,
  zone_enter: 0.5, // first 3 visits only
  zoneEnterMaxVisits: 3,
  zoneDwellPerLnMinute: 0.8, // × ln(1 + active minutes), capped
  zoneDwellCapMinutes: 10,
  npc_talk: 0.7,
  npc_listen_complete: 0.5,
  dialogue_choice: 2.0,
  quest_accept: 2.0,
  quest_complete: 1.5,
  item_pickup: 0.8,
  item_inspect: 0.4,
  /** Older sessions count less: weight × 0.5^(sessions ago / halfLife). */
  sessionHalfLife: 6,
};

/** Looks up the tag strengths of whatever an event refers to (zone, NPC, item, option…). Provided by the game. */
export interface ContentTags {
  zone(id: string): Weights | undefined;
  npc(id: string): Weights | undefined;
  item(id: string): Weights | undefined;
  /** Picture-choice option (quiz answer IDs). */
  option(id: string): Weights | undefined;
  character(id: string): Weights | undefined;
  quest(id: string): Weights | undefined;
}

export interface SignalProfile {
  /** Exposure-normalized weights on the same scale as quiz answers; pass as RecommendRequest.weights. */
  weights: Weights;
  /** Genres sorted strongest first (only those with positive weight). */
  topGenres: Genre[];
}

function addScaled(into: Weights, tags: Weights | undefined, k: number) {
  if (!tags || !k) return;
  for (const [t, s] of Object.entries(tags)) into[t] = (into[t] ?? 0) + s * k;
}

export function eventsToProfile(events: GameEvent[], content: ContentTags, w = EVENT_WEIGHTS): SignalProfile {
  // Session order → decay factor.
  const firstSeen = new Map<string, string>();
  for (const e of events) {
    const f = firstSeen.get(e.session_id);
    if (!f || e.ts < f) firstSeen.set(e.session_id, e.ts);
  }
  const order = [...firstSeen.entries()].sort((a, b) => a[1].localeCompare(b[1])).map(([s]) => s);
  const sessionsAgo = new Map(order.map((s, i) => [s, order.length - 1 - i]));

  const raw: Weights = {};
  const exposure: Weights = {};
  const zoneVisits = new Map<string, number>();

  for (const e of events) {
    const decay = 0.5 ** ((sessionsAgo.get(e.session_id) ?? 0) / w.sessionHalfLife);
    const p = e.payload;
    switch (e.type) {
      case "character_pick":
        addScaled(raw, content.character(String(p.character_id)), w.character_pick * decay);
        break;
      case "zone_enter": {
        const z = e.zone_id ?? "";
        const n = (zoneVisits.get(z) ?? 0) + 1;
        zoneVisits.set(z, n);
        addScaled(exposure, content.zone(z), 1);
        if (n <= w.zoneEnterMaxVisits) addScaled(raw, content.zone(z), w.zone_enter * decay);
        break;
      }
      case "zone_exit": {
        const min = Math.min(Number(p.active_ms ?? 0) / 60_000, w.zoneDwellCapMinutes);
        addScaled(raw, content.zone(e.zone_id ?? ""), w.zoneDwellPerLnMinute * Math.log1p(min) * decay);
        break;
      }
      case "npc_talk":
        addScaled(raw, content.npc(String(p.npc_id)), w.npc_talk * decay);
        break;
      case "npc_listen_complete":
        addScaled(raw, content.npc(String(p.npc_id)), w.npc_listen_complete * decay);
        break;
      case "dialogue_choice": {
        const shown = Array.isArray(p.options_shown) ? p.options_shown : [];
        for (const o of shown) addScaled(exposure, content.option(o), 1 / Math.max(1, shown.length));
        addScaled(raw, content.option(String(p.option_id)), w.dialogue_choice * decay);
        break;
      }
      case "quest_accept":
        addScaled(raw, content.quest(String(p.quest_id)), w.quest_accept * decay);
        break;
      case "quest_complete":
        addScaled(raw, content.quest(String(p.quest_id)), w.quest_complete * decay);
        break;
      case "item_pickup":
        addScaled(raw, content.item(String(p.item_id)), w.item_pickup * decay);
        break;
      case "item_inspect":
        addScaled(raw, content.item(String(p.item_id)), w.item_inspect * decay);
        break;
      default:
        break; // book events are handled by recommend() ratings in Sprint 3
    }
  }

  // Exposure normalization: a tag the kid saw a lot but rarely chose counts less (plan.md §3.5).
  const weights: Weights = {};
  for (const [t, v] of Object.entries(raw)) {
    const norm = v / Math.sqrt(1 + (exposure[t] ?? 0));
    weights[t] = Math.max(-20, Math.min(20, Math.round(norm * 100) / 100));
  }
  const topGenres = GENRES.filter((g) => (weights[g] ?? 0) > 0).sort((a, b) => weights[b]! - weights[a]! || GENRES.indexOf(a) - GENRES.indexOf(b));
  return { weights, topGenres };
}
