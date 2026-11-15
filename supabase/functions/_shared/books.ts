// Clients for Open Library (primary), Google Books (gap filler) and NYT Books (optional).
// All calls go through PoliteHttp + a cache. Nothing here runs in a kid's browser.
import type { Genre } from "../../../packages/recs/src/index.ts";
import { cached, TTL, type CacheStore } from "./cache.ts";
import type { PoliteHttp } from "./http.ts";

export const OL_HOST = "openlibrary.org";
export const OL_COVERS_HOST = "covers.openlibrary.org";
export const GOOGLE_HOST = "www.googleapis.com";

/** Minimum gaps per host: Open Library ~1 req/s, others light. */
export const MIN_GAP_MS = { [OL_HOST]: 1000, [OL_COVERS_HOST]: 300, [GOOGLE_HOST]: 200, "api.nytimes.com": 12_000 };

export function olUserAgent(contact: string | undefined): string {
  return `BookQuest/0.1 (${contact || "contact-not-set"})`;
}

// ---------- kid filters ----------

const KID_SUBJECT = /juvenile fiction|juvenile literature|children/i;
const ADULT_SUBJECT = /\b(erotic|erotica|sexual|adult fiction|romance fiction|true crime)\b/i;

/** Spec: keep only live results whose subjects include "juvenile fiction" or "children". */
export function isKidSubjects(subjects: string[] | undefined): boolean {
  if (!subjects?.length) return false;
  return subjects.some((s) => KID_SUBJECT.test(s)) && !subjects.some((s) => ADULT_SUBJECT.test(s));
}

/** Spec: skip any Google Books volume whose maturityRating is not NOT_MATURE. */
export function isGoogleKidSafe(v: GoogleVolume): boolean {
  return v.volumeInfo?.maturityRating === "NOT_MATURE";
}

/** Open Library subject to search for live "New discovery" picks, per genre. */
export const GENRE_SUBJECT: Record<Genre, string> = {
  funny: "humorous stories",
  adventure: "adventure and adventurers",
  fantasy: "fantasy",
  scifi: "science fiction",
  mystery: "mystery and detective stories",
  spooky: "ghosts",
  heart: "friendship",
  sports: "sports",
  real: "family life",
};

// ---------- Open Library ----------

export interface OlDoc {
  key: string; // "/works/OL82563W"
  title: string;
  author_name?: string[];
  cover_i?: number;
  subject?: string[];
  first_publish_year?: number;
  isbn?: string[];
}

const OL_FIELDS = "key,title,author_name,cover_i,subject,first_publish_year,isbn";

export class OpenLibrary {
  private http: PoliteHttp;
  private cache: CacheStore;
  constructor(http: PoliteHttp, cache: CacheStore) {
    this.http = http;
    this.cache = cache;
  }

  private search(params: Record<string, string>, limit: number): Promise<OlDoc[]> {
    const qs = new URLSearchParams({ ...params, fields: OL_FIELDS, limit: String(limit) });
    const url = `https://${OL_HOST}/search.json?${qs}`;
    return cached(this.cache, `ol:search:${qs}`, TTL.search, async () => {
      const r = await this.http.getJson<{ docs?: OlDoc[] }>(url);
      return r.docs ?? [];
    });
  }

  /** Free search by title/author/subject words. */
  searchBooks(q: string, limit = 20) {
    return this.search({ q }, limit);
  }

  /** Best match for one of our curated books. */
  async findWork(title: string, author: string): Promise<OlDoc | undefined> {
    const docs = await this.search({ title, author }, 5);
    return docs.find((d) => d.cover_i) ?? docs[0];
  }

  /** Books by an author, kid-filtered. */
  async authorBooks(name: string, limit = 30): Promise<OlDoc[]> {
    const docs = await this.search({ author: name }, limit);
    return docs.filter((d) => isKidSubjects(d.subject));
  }

  /** Kid-filtered books for a subject, used for "New discovery" picks. */
  async subjectBooks(subject: string, limit = 30): Promise<OlDoc[]> {
    const docs = await this.search({ q: `subject:"${subject}" subject:"juvenile fiction"` }, limit);
    return docs.filter((d) => isKidSubjects(d.subject));
  }

  /** Work description (string or {value}). */
  async description(workKey: string): Promise<string | undefined> {
    if (!/^\/works\/OL\d+W$/.test(workKey)) return undefined;
    return cached(this.cache, `ol:work:${workKey}`, TTL.work, async () => {
      const w = await this.http.getJson<{ description?: string | { value: string } }>(`https://${OL_HOST}${workKey}.json`);
      const d = typeof w.description === "string" ? w.description : w.description?.value;
      return d ?? null;
    }).then((d) => d ?? undefined);
  }

  static coverUrl(coverId: number, size: "S" | "M" | "L" = "M"): string {
    return `https://${OL_COVERS_HOST}/b/id/${coverId}-${size}.jpg`;
  }
}

// ---------- Google Books ----------

export interface GoogleVolume {
  id: string;
  volumeInfo?: {
    title?: string;
    authors?: string[];
    description?: string;
    categories?: string[];
    maturityRating?: string;
    pageCount?: number;
    imageLinks?: { thumbnail?: string; smallThumbnail?: string };
    industryIdentifiers?: { type: string; identifier: string }[];
  };
}

export class GoogleBooks {
  private http: PoliteHttp;
  private cache: CacheStore;
  private apiKey?: string;
  constructor(http: PoliteHttp, cache: CacheStore, apiKey?: string) {
    this.http = http;
    this.cache = cache;
    this.apiKey = apiKey;
  }

  get enabled() {
    return Boolean(this.apiKey);
  }

  /** Lookup used only to fill gaps (cover/description). Returns undefined if not found or not kid-safe. */
  async lookup(title: string, author: string, isbn?: string): Promise<GoogleVolume | undefined> {
    if (!this.apiKey) return undefined;
    const q = isbn ? `isbn:${isbn}` : `intitle:${title} inauthor:${author}`;
    const qs = new URLSearchParams({ q, maxResults: "5", printType: "books", key: this.apiKey });
    const items = await cached(this.cache, `gb:${q}`, TTL.google, async () => {
      const r = await this.http.getJson<{ items?: GoogleVolume[] }>(`https://${GOOGLE_HOST}/books/v1/volumes?${qs}`);
      return r.items ?? [];
    });
    return items.find(isGoogleKidSafe);
  }

  static coverUrl(v: GoogleVolume): string | undefined {
    const u = v.volumeInfo?.imageLinks?.thumbnail ?? v.volumeInfo?.imageLinks?.smallThumbnail;
    return u?.replace(/^http:/, "https:");
  }
}

// ---------- NYT (optional) ----------

export const NYT_LISTS = ["picture-books", "childrens-middle-grade-hardcover", "series-books"] as const;

export interface NytBook {
  title: string;
  author: string;
  primary_isbn13?: string;
  book_image?: string;
  description?: string;
}

export class NytBooks {
  private http: PoliteHttp;
  private cache: CacheStore;
  private apiKey?: string;
  constructor(http: PoliteHttp, cache: CacheStore, apiKey?: string) {
    this.http = http;
    this.cache = cache;
    this.apiKey = apiKey;
  }
  get enabled() {
    return Boolean(this.apiKey);
  }
  async list(name: (typeof NYT_LISTS)[number]): Promise<NytBook[]> {
    if (!this.apiKey) return [];
    const url = `https://api.nytimes.com/svc/books/v3/lists/current/${name}.json?api-key=${encodeURIComponent(this.apiKey)}`;
    return cached(this.cache, `nyt:${name}`, TTL.nyt, async () => {
      const r = await this.http.getJson<{ results?: { books?: NytBook[] } }>(url);
      return r.results?.books ?? [];
    });
  }
}
