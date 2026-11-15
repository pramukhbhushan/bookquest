// Records gameplay events (plan.md §3.4 schema) into the save. IDs only; never free text.
import type { EventType, GameEvent } from "@bookquest/recs";
import type { SaveData } from "./save.ts";

function uuid(): string {
  return globalThis.crypto?.randomUUID?.() ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

export class Tracker {
  private save: SaveData;
  private persist: () => void;
  private sessionId = `ses_${uuid().slice(0, 12)}`;

  constructor(save: SaveData, persist: () => void) {
    this.save = save;
    this.persist = persist;
  }

  log(type: EventType, payload: GameEvent["payload"] = {}, zone_id?: string): GameEvent {
    const e: GameEvent = {
      event_id: uuid(),
      v: 1,
      session_id: this.sessionId,
      chapter: this.save.quests + 1,
      type,
      ts: new Date().toISOString(),
      ...(zone_id && { zone_id }),
      payload,
    };
    this.save.events.push(e);
    this.persist();
    return e;
  }
}
