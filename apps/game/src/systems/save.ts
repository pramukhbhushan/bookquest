// Guest save, kept only in this browser (IndexedDB, falling back to localStorage, then memory).
// COPPA: nothing here is sent to a server in guest mode.
import type { GameEvent, PastChest } from "@bookquest/recs";

export type RatingValue = "up" | "down" | "not_read";

export interface SaveData {
  v: 2;
  createdAt: string;
  character?: string;
  /** 0 = K–1, 1 = 2–3, 2 = 4–5 */
  grade?: 0 | 1 | 2;
  /** Stop id → option id, for the current quest. */
  answers: Record<string, string>;
  /** Saved treasure books (book ids), newest last. */
  backpack: string[];
  ratings: Record<string, RatingValue>;
  /** Books the kid already read and loved ("Books I love" shelf). */
  favorites: string[];
  chests: PastChest[];
  hats: string[];
  hat?: string;
  quests: number;
  events: GameEvent[];
}

export const MAX_EVENTS = 3000;
const KEY = "bq-save-v2";

export function newSave(): SaveData {
  return { v: 2, createdAt: new Date().toISOString(), answers: {}, backpack: [], ratings: {}, favorites: [], chests: [], hats: [], quests: 0, events: [] };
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

const valid = (v: unknown): v is SaveData => Boolean(v) && (v as SaveData).v === 2;

export async function loadSave(): Promise<SaveData | undefined> {
  try {
    const db = await openDb();
    const v = await new Promise<unknown>((resolve, reject) => {
      const r = db.transaction("kv").objectStore("kv").get(KEY);
      r.onsuccess = () => resolve(r.result);
      r.onerror = () => reject(r.error);
    });
    if (valid(v)) return v;
  } catch {
    /* fall through */
  }
  try {
    const raw = localStorage.getItem(KEY);
    const v = raw ? JSON.parse(raw) : undefined;
    if (valid(v)) return v;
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
