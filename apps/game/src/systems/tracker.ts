// Records gameplay events (plan.md §3.4) into the save, tracks active time per zone,
// and recomputes the interest profile that drives the Story Compass.
import { eventsToProfile, type ContentTags, type EventType, type GameEvent, type SignalProfile } from "@bookquest/recs";
import { itemById, npcById, optionTags, zoneById } from "../content/world.ts";
import { HEROES } from "../art/sprites.ts";
import type { SaveData } from "./save.ts";

const IDLE_MS = 30_000;

export const CONTENT_TAGS: ContentTags = {
  zone: (id) => zoneById.get(id)?.tags,
  npc: (id) => npcById.get(id)?.tags,
  item: (id) => itemById.get(id)?.tags,
  option: (id) => optionTags(id),
  // Characters reuse their quiz-answer weights (pip, juno, rex).
  character: (id) => (id in HEROES ? optionTags(id) : undefined),
  quest: () => undefined,
};

function uuid(): string {
  return globalThis.crypto?.randomUUID?.() ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

export class Tracker {
  private save: SaveData;
  private sessionId = `ses_${uuid().slice(0, 12)}`;
  private lastInputAt = Date.now();
  private currentZone: string | null = null;
  private zoneActiveMs = 0;
  private zoneVisits = new Map<string, number>();
  private onChange: (p: SignalProfile, e: GameEvent) => void;
  private persist: () => void;
  profile: SignalProfile;

  constructor(save: SaveData, persist: () => void, onChange: (p: SignalProfile, e: GameEvent) => void) {
    this.save = save;
    this.persist = persist;
    this.onChange = onChange;
    for (const e of save.events) if (e.type === "zone_enter" && e.zone_id) this.zoneVisits.set(e.zone_id, (this.zoneVisits.get(e.zone_id) ?? 0) + 1);
    this.profile = eventsToProfile(save.events, CONTENT_TAGS);
    save.sessions += 1;
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "hidden") this.flushZone(false);
    });
  }

  /** Call on any tap/key so idle time is not counted as play. */
  input() {
    this.lastInputAt = Date.now();
  }

  /** Call every frame with elapsed ms. */
  tick(dtMs: number) {
    if (this.currentZone && document.visibilityState === "visible" && Date.now() - this.lastInputAt < IDLE_MS) this.zoneActiveMs += dtMs;
  }

  log(type: EventType, payload: GameEvent["payload"] = {}, zone_id = this.currentZone ?? undefined): GameEvent {
    const e: GameEvent = {
      event_id: uuid(),
      v: 1,
      session_id: this.sessionId,
      chapter: this.save.chapter,
      type,
      ts: new Date().toISOString(),
      ...(zone_id && { zone_id }),
      payload,
    };
    this.save.events.push(e);
    this.profile = eventsToProfile(this.save.events, CONTENT_TAGS);
    this.persist();
    this.onChange(this.profile, e);
    return e;
  }

  /** Zone changes → zone_exit (with active time) + zone_enter. Trails between zones are not zones. */
  setZone(zone: string) {
    const z = zone === "trail" ? null : zone;
    if (z === this.currentZone) return;
    this.flushZone(true);
    this.currentZone = z;
    this.zoneActiveMs = 0;
    if (z) {
      const n = (this.zoneVisits.get(z) ?? 0) + 1;
      this.zoneVisits.set(z, n);
      this.log("zone_enter", { visit_no: n }, z);
    }
  }

  private flushZone(log: boolean) {
    if (!this.currentZone || this.zoneActiveMs < 1000) return;
    if (log) this.log("zone_exit", { active_ms: Math.round(this.zoneActiveMs) }, this.currentZone);
    else {
      // Tab hidden: record time so far without spamming the compass.
      this.save.events.push({
        event_id: uuid(), v: 1, session_id: this.sessionId, chapter: this.save.chapter, type: "zone_exit",
        ts: new Date().toISOString(), zone_id: this.currentZone, payload: { active_ms: Math.round(this.zoneActiveMs) },
      });
      this.persist();
    }
    this.zoneActiveMs = 0;
  }
}
