// Two-level cache: in-memory LRU in front of an optional persistent store
// (Postgres `api_cache` table in production, a JSON file folder in local scripts).

export interface CacheStore {
  get(key: string): Promise<unknown | undefined>;
  set(key: string, value: unknown, ttlMs: number): Promise<void>;
}

export const TTL = {
  search: 7 * 24 * 3600_000,
  work: 30 * 24 * 3600_000,
  author: 30 * 24 * 3600_000,
  nyt: 7 * 24 * 3600_000,
  google: 30 * 24 * 3600_000,
  /** Remember "not found / failed" briefly so we don't hammer an API that is down. */
  miss: 3600_000,
};

export class MemoryCache implements CacheStore {
  private map = new Map<string, { value: unknown; expiresAt: number }>();
  private max: number;
  private now: () => number;
  hits = 0;
  misses = 0;
  constructor(max = 500, now: () => number = Date.now) {
    this.max = max;
    this.now = now;
  }
  get(key: string): Promise<unknown | undefined> {
    const e = this.map.get(key);
    if (!e || e.expiresAt < this.now()) {
      if (e) this.map.delete(key);
      this.misses++;
      return Promise.resolve(undefined);
    }
    this.map.delete(key); // refresh LRU position
    this.map.set(key, e);
    this.hits++;
    return Promise.resolve(e.value);
  }
  set(key: string, value: unknown, ttlMs: number): Promise<void> {
    this.map.delete(key);
    this.map.set(key, { value, expiresAt: this.now() + ttlMs });
    while (this.map.size > this.max) this.map.delete(this.map.keys().next().value!);
    return Promise.resolve();
  }
  get size() {
    return this.map.size;
  }
}

/** Memory first, then the persistent store; persistent hits are copied into memory. */
export class TieredCache implements CacheStore {
  memory: MemoryCache;
  private store?: CacheStore;
  constructor(memory: MemoryCache, store?: CacheStore) {
    this.memory = memory;
    this.store = store;
  }
  async get(key: string) {
    const m = await this.memory.get(key);
    if (m !== undefined || !this.store) return m;
    try {
      const v = await this.store.get(key);
      if (v !== undefined) await this.memory.set(key, v, TTL.miss);
      return v;
    } catch {
      return undefined; // a cache failure must never break recommendations
    }
  }
  async set(key: string, value: unknown, ttlMs: number) {
    await this.memory.set(key, value, ttlMs);
    try {
      await this.store?.set(key, value, ttlMs);
    } catch {
      /* ignore */
    }
  }
}

/**
 * Supabase auth headers. New-style keys (sb_secret_…, sb_publishable_…) go only in `apikey`;
 * legacy JWT keys (service_role) also go in `Authorization: Bearer`.
 */
export function supabaseAuthHeaders(key: string): Record<string, string> {
  return key.startsWith("sb_") ? { apikey: key } : { apikey: key, Authorization: `Bearer ${key}` };
}

/** Persistent store backed by the `api_cache` table through Supabase's REST API (no SDK needed). */
export class SupabaseRestCache implements CacheStore {
  private url: string;
  private key: string;
  private fetchFn: typeof fetch;
  constructor(supabaseUrl: string, serviceRoleKey: string, fetchFn: typeof fetch = fetch) {
    this.url = `${supabaseUrl}/rest/v1/api_cache`;
    this.key = serviceRoleKey;
    this.fetchFn = fetchFn;
  }
  private headers(extra: Record<string, string> = {}) {
    return { ...supabaseAuthHeaders(this.key), "Content-Type": "application/json", ...extra };
  }
  async get(key: string) {
    const q = `${this.url}?key=eq.${encodeURIComponent(key)}&expires_at=gt.${new Date().toISOString()}&select=value`;
    const res = await this.fetchFn(q, { headers: this.headers() });
    if (!res.ok) return undefined;
    const rows = (await res.json()) as { value: unknown }[];
    return rows[0]?.value;
  }
  async set(key: string, value: unknown, ttlMs: number) {
    await this.fetchFn(`${this.url}?on_conflict=key`, {
      method: "POST",
      headers: this.headers({ Prefer: "resolution=merge-duplicates,return=minimal" }),
      body: JSON.stringify({ key, value, expires_at: new Date(Date.now() + ttlMs).toISOString() }),
    });
  }
}

/** Cache-aside helper: return the cached value or compute and store it. */
export async function cached<T>(cache: CacheStore, key: string, ttlMs: number, load: () => Promise<T>): Promise<T> {
  const hit = await cache.get(key);
  if (hit !== undefined) return hit as T;
  const v = await load();
  await cache.set(key, v, ttlMs);
  return v;
}
