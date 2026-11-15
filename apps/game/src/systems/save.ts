// Guest save, kept only in this browser (IndexedDB, falling back to localStorage, then memory).
// COPPA: nothing here is sent to a server in guest mode.
import type { GameEvent } from "@bookquest/recs";
import type { CharacterId, Pt } from "../content/world.ts";

export interface SaveData {
  v: 1;
  createdAt: string;
  character?: CharacterId;
  /** 0 = K–1, 1 = 2–3, 2 = 4–5 */
  grade?: 0 | 1 | 2;
  introDone: boolean;
  chapter: number;
  pos: Pt;
  /** Item IDs collected (stars + treasures). */
  items: string[];
  /** NPC id → option chosen. */
  talked: Record<string, string>;
  /** Zones Page has already welcomed you to. */
  welcomed: string[];
  events: GameEvent[];
  sessions: number;
}

export const MAX_EVENTS = 3000;
const KEY = "bq-save-v1";

export function newSave(start: Pt): SaveData {
  return { v: 1, createdAt: new Date().toISOString(), introDone: false, chapter: 1, pos: start, items: [], talked: {}, welcomed: [], events: [], sessions: 0 };
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open("bookquest", 1);
    req.onupgradeneeded = () => req.result.createObjectStore("kv");
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

let memory: SaveData | undefined;

export async function loadSave(): Promise<SaveData | undefined> {
  try {
    const db = await openDb();
    const v = await new Promise<unknown>((resolve, reject) => {
      const r = db.transaction("kv").objectStore("kv").get(KEY);
      r.onsuccess = () => resolve(r.result);
      r.onerror = () => reject(r.error);
    });
    if (v && (v as SaveData).v === 1) return v as SaveData;
  } catch {
    /* fall through */
  }
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return JSON.parse(raw) as SaveData;
  } catch {
    /* fall through */
  }
  return memory;
}

export async function writeSave(s: SaveData): Promise<void> {
  if (s.events.length > MAX_EVENTS) s.events = s.events.slice(-MAX_EVENTS);
  memory = s;
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction("kv", "readwrite");
      tx.objectStore("kv").put(structuredClone(s), KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    return;
  } catch {
    /* fall through */
  }
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    /* memory only (private mode) */
  }
}

export async function clearSave(): Promise<void> {
  memory = undefined;
  try {
    const db = await openDb();
    db.transaction("kv", "readwrite").objectStore("kv").delete(KEY);
  } catch {
    /* ignore */
  }
  try {
    localStorage.removeItem(KEY);
  } catch {
    /* ignore */
  }
}
