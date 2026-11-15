// Polite HTTP for third-party book APIs: a per-host minimum gap between requests,
// a timeout, and retries with exponential backoff + jitter on 429/5xx/network errors.
// Runs in Node 24 and Deno (uses only fetch, AbortController, setTimeout).

export type FetchFn = (input: string, init?: RequestInit) => Promise<Response>;

export interface HttpOptions {
  fetch?: FetchFn;
  /** Minimum ms between requests to the same host (Open Library asks for ~1/s). */
  minGapMs?: Record<string, number>;
  userAgent?: string;
  sleep?: (ms: number) => Promise<void>;
  random?: () => number;
}

export interface GetOptions {
  retries?: number; // extra attempts after the first
  timeoutMs?: number;
  baseDelayMs?: number;
}

export class HttpError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

const realSleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

export class PoliteHttp {
  private fetchFn: FetchFn;
  private minGap: Record<string, number>;
  private userAgent?: string;
  private sleep: (ms: number) => Promise<void>;
  private random: () => number;
  /** Per-host chain of pending requests, so calls to one host run one at a time. */
  private chains = new Map<string, Promise<unknown>>();
  private lastAt = new Map<string, number>();

  constructor(opts: HttpOptions = {}) {
    this.fetchFn = opts.fetch ?? ((i, init) => fetch(i, init));
    this.minGap = opts.minGapMs ?? {};
    this.userAgent = opts.userAgent;
    this.sleep = opts.sleep ?? realSleep;
    this.random = opts.random ?? Math.random;
  }

  async getJson<T>(url: string, opts: GetOptions = {}): Promise<T> {
    const res = await this.get(url, opts);
    return (await res.json()) as T;
  }

  async get(url: string, opts: GetOptions = {}): Promise<Response> {
    const { retries = 2, timeoutMs = 8000, baseDelayMs = 1000 } = opts;
    let lastErr: unknown;
    for (let attempt = 0; attempt <= retries; attempt++) {
      if (attempt > 0) {
        const delay = Math.min(60_000, baseDelayMs * 2 ** (attempt - 1));
        await this.sleep(delay / 2 + this.random() * (delay / 2));
      }
      try {
        const res = await this.throttled(url, timeoutMs);
        if (res.ok) return res;
        if (res.status === 429 || res.status >= 500) {
          lastErr = new HttpError(res.status, `${res.status} from ${new URL(url).host}`);
          continue;
        }
        throw new HttpError(res.status, `${res.status} from ${new URL(url).host}`);
      } catch (e) {
        if (e instanceof HttpError && e.status < 500 && e.status !== 429) throw e;
        lastErr = e;
      }
    }
    throw lastErr;
  }

  private throttled(url: string, timeoutMs: number): Promise<Response> {
    const host = new URL(url).host;
    const gap = this.minGap[host] ?? 0;
    const prev = this.chains.get(host) ?? Promise.resolve();
    const run = prev.catch(() => {}).then(async () => {
      const wait = (this.lastAt.get(host) ?? 0) + gap - Date.now();
      if (wait > 0) await this.sleep(wait);
      this.lastAt.set(host, Date.now());
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), timeoutMs);
      try {
        const headers: Record<string, string> = { Accept: "application/json" };
        if (this.userAgent) headers["User-Agent"] = this.userAgent;
        return await this.fetchFn(url, { headers, signal: ctrl.signal });
      } finally {
        clearTimeout(timer);
      }
    });
    this.chains.set(host, run);
    return run;
  }
}
