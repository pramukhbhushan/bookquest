import { answerEffect } from "./answers.ts";
import { bandIndex, GENRES, normAuthor, type Genre, type GradeBand } from "./taxonomy.ts";
import type {
  CatalogBook,
  RatingInput,
  RecommendedBook,
  RecommendRequest,
  RecommendResult,
  Weights,
} from "./types.ts";

/**
 * Every tunable number lives here. docs/scoring.md explains each one.
 * The defaults reproduce the v0 prototype's ranking, plus ratings.
 */
export const DEFAULT_WEIGHTS = {
  /** Book fits the kid's grade band. */
  inBand: 6,
  /** Book is one band away (allowed, small penalty). Two bands away = never shown. */
  adjacentBand: -1,
  /** Book is by an author the kid picked. */
  favoriteAuthor: 7,
  /** Book is a read-alike we linked to an author the kid picked. */
  readAlike: 6,
  /** Per 👍: added to the rated book's genre and each tag. 👎 subtracts. */
  ratingTag: 2,
  /** Per 👍: added to other books by the same author. 👎 subtracts. */
  ratingAuthor: 5,
  /** Subtracted per earlier pick of the same genre while ranking (spreads genres across pages). */
  variety: 4,
  /** A page below this best match (score without the grade bonus) is "weak" → try a live discovery. */
  weakMatch: 1,
  defaultPageSize: 3,
  maxPageSize: 12,
};
export type EngineWeights = typeof DEFAULT_WEIGHTS;

export interface EngineOptions {
  weights?: Partial<EngineWeights>;
  /** How to build a cover URL. The backend sets this so covers go through our own proxy. */
  coverUrl?: (book: CatalogBook) => string | null;
}

interface Profile {
  weights: Weights;
  /** normAuthor(name) → affinity points (favorites, 👍/👎 ratings). */
  authorPoints: Map<string, number>;
  favoriteAuthors: Map<string, string>; // norm → display name
  likedBooks: RatingInput[]; // 👍 ratings, for "Because you liked <title>"
  excluded: Set<string>;
  /** Full reason sentences with the weights behind them (quiz answers + gameplay hints). */
  reasonSources: { text: string; weights: Weights }[];
}

/** Turn answers, direct weights, favorite authors, and ratings into one profile. */
export function buildProfile(req: RecommendRequest, catalog: CatalogBook[], w: EngineWeights): Profile {
  const weights: Weights = {};
  const add = (k: string, v: number) => (weights[k] = (weights[k] ?? 0) + v);
  const reasonSources: Profile["reasonSources"] = [];

  for (const id of req.answers ?? []) {
    const eff = answerEffect(id);
    if (!eff) continue;
    reasonSources.push({ text: `Because you picked “${eff.label}”`, weights: eff.weights });
    for (const [k, v] of Object.entries(eff.weights)) add(k, v);
  }
  for (const [k, v] of Object.entries(req.weights ?? {})) add(k, v);
  // Hints only explain picks; their weights are already inside req.weights.
  for (const h of req.hints ?? []) reasonSources.push({ text: `Because you ${h.phrase}`, weights: h.weights });

  const favoriteAuthors = new Map<string, string>();
  for (const a of req.favoriteAuthors ?? []) favoriteAuthors.set(normAuthor(a), a);

  const authorPoints = new Map<string, number>();
  const byId = new Map(catalog.map((b) => [b.id, b]));
  const likedBooks: RatingInput[] = [];
  const excluded = new Set<string>(req.booksRead ?? []);

  for (const r of req.ratings ?? []) {
    excluded.add(r.bookId);
    const book = byId.get(r.bookId);
    const genre = book?.genre ?? r.genre;
    const tags = book?.tags ?? r.tags ?? [];
    const authors = book?.authors ?? r.authors ?? [];
    const sign = r.value === "up" ? 1 : -1;
    for (const k of [genre, ...tags]) if (k) add(k, sign * w.ratingTag);
    for (const a of authors) {
      const n = normAuthor(a);
      authorPoints.set(n, (authorPoints.get(n) ?? 0) + sign * w.ratingAuthor);
    }
    if (r.value === "up") likedBooks.push({ ...r, title: book?.title ?? r.title, genre, tags, authors });
  }

  return { weights, authorPoints, favoriteAuthors, likedBooks, excluded, reasonSources };
}

export interface Scored {
  book: CatalogBook;
  index: number;
  score: number;
  /** Score without the grade term; used to detect weak pages. */
  match: number;
  reason: string;
  /** Points from favorite authors / read-alikes (already inside score). The chest's golden slot ignores them. */
  authorBoost: number;
  /** Reason from answers / gameplay / 👍 books, ignoring favorite-author boosts. */
  playReason: string;
}

function bookKeys(b: CatalogBook): string[] {
  return [b.genre, ...b.tags];
}

function gradeTerm(book: CatalogBook, band: GradeBand, w: EngineWeights): number | null {
  const target = bandIndex(band);
  const dist = Math.min(...book.gradeBands.map((g) => Math.abs(bandIndex(g) - target)));
  if (dist === 0) return w.inBand;
  if (dist === 1) return w.adjacentBand;
  return null; // too far: exclude
}

function scoreBook(book: CatalogBook, index: number, req: RecommendRequest, p: Profile, w: EngineWeights): Scored | null {
  if (p.excluded.has(book.id)) return null;
  const grade = gradeTerm(book, req.grade, w);
  if (grade === null) return null;

  const norms = book.authors.map(normAuthor);
  const favAuthor = norms.find((n) => p.favoriteAuthors.has(n));
  // Skip a favorite author's most famous book: they've probably read it.
  if (favAuthor && book.famousFor) return null;

  let match = 0;
  for (const k of bookKeys(book)) match += p.weights[k] ?? 0;

  let reason = "";
  let authorBoost = 0;
  if (favAuthor) {
    authorBoost = w.favoriteAuthor;
    reason = `More from ${p.favoriteAuthors.get(favAuthor)}, an author you already like`;
  } else {
    const alike = (book.readAlikeAuthors ?? []).find((a) => p.favoriteAuthors.has(normAuthor(a)));
    if (alike) {
      authorBoost = w.readAlike;
      reason = `Because you liked ${p.favoriteAuthors.get(normAuthor(alike))}`;
    }
  }
  match += authorBoost;

  let authorRating = 0;
  for (const n of norms) authorRating += p.authorPoints.get(n) ?? 0;
  match += authorRating;

  const playReason = pickReason(book, p, authorRating);
  if (!reason) reason = playReason;
  // Earlier catalog order wins ties, so the output is deterministic.
  return { book, index, score: match + grade - index * 1e-4, match, reason, authorBoost, playReason };
}

/** Kid-language reason: the answer or 👍 book that overlaps this book the most. */
function pickReason(book: CatalogBook, p: Profile, authorRating: number): string {
  const keys = bookKeys(book);
  const norms = new Set(book.authors.map(normAuthor));
  if (authorRating > 0) {
    const liked = p.likedBooks.find((r) => r.title && (r.authors ?? []).some((a) => norms.has(normAuthor(a))));
    if (liked) return `Because you liked ${liked.title}`;
  }
  let best = 0;
  let reason = "";
  for (const a of p.reasonSources) {
    const ov = keys.reduce((s, k) => s + (a.weights[k] ?? 0), 0);
    if (ov > best) [best, reason] = [ov, a.text];
  }
  for (const r of p.likedBooks) {
    if (!r.title) continue;
    const rk = new Set([r.genre, ...(r.tags ?? [])]);
    const ov = keys.filter((k) => rk.has(k as Genre)).length * 2;
    if (ov > best) [best, reason] = [ov, `Because you liked ${r.title}`];
  }
  return reason || "A favorite for readers your age";
}

/**
 * Greedy variety re-rank over the whole list: each pick lowers the score of later books in the same genre.
 * On top of that, a page may never be all one genre while another genre is still available.
 */
function varietyRank(items: Scored[], pageSize: number, w: EngineWeights): Scored[] {
  const pool = items.slice();
  const used: Record<string, number> = {};
  const out: Scored[] = [];
  const maxPerPage = Math.max(1, pageSize - 1);
  while (pool.length) {
    const pageStart = out.length - (out.length % pageSize);
    const inPage: Record<string, number> = {};
    for (const x of out.slice(pageStart)) inPage[x.book.genre] = (inPage[x.book.genre] ?? 0) + 1;
    const allowed = pool.filter((x) => (inPage[x.book.genre] ?? 0) < maxPerPage);
    const candidates = allowed.length ? allowed : pool;
    let best = candidates[0];
    let bestV = -Infinity;
    for (const x of candidates) {
      const v = x.score - w.variety * (used[x.book.genre] ?? 0);
      if (v > bestV) [best, bestV] = [x, v];
    }
    pool.splice(pool.indexOf(best), 1);
    used[best.book.genre] = (used[best.book.genre] ?? 0) + 1;
    out.push(best);
  }
  return out;
}

function storyTypes(p: Profile, ranked: Scored[]): Genre[] {
  return GENRES.map((g) => [g, (p.weights[g] ?? 0) + ranked.slice(0, 6).filter((x) => x.book.genre === g).length * 0.5] as const)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([g]) => g);
}

/** Score every eligible book (grade filter, exclusions, favorite-author skip applied). Used by recommend() and the chest loot. */
export function scoreCatalog(req: RecommendRequest, catalog: CatalogBook[], opts: EngineOptions = {}) {
  const w: EngineWeights = { ...DEFAULT_WEIGHTS, ...opts.weights };
  const profile = buildProfile(req, catalog, w);
  const scored: Scored[] = [];
  catalog.forEach((b, i) => {
    const s = scoreBook(b, i, req, profile, w);
    if (s) scored.push(s);
  });
  return { scored, profile, w };
}

/** Pure function: same input → same output. No I/O. */
export function recommend(req: RecommendRequest, catalog: CatalogBook[], opts: EngineOptions = {}): RecommendResult {
  const { scored, profile, w } = scoreCatalog(req, catalog, opts);
  const pageSize = Math.min(Math.max(1, req.pageSize ?? w.defaultPageSize), w.maxPageSize);
  const page = Math.max(0, req.page ?? 0);
  const ranked = varietyRank(scored, pageSize, w);
  const slice = ranked.slice(page * pageSize, page * pageSize + pageSize);
  const coverUrl = opts.coverUrl ?? (() => null);

  const books: RecommendedBook[] = slice.map((x) => ({
    id: x.book.id,
    title: x.book.title,
    author: x.book.author,
    coverUrl: coverUrl(x.book),
    genre: x.book.genre,
    gradeBands: x.book.gradeBands,
    reason: x.reason,
    source: "catalog",
    score: Math.round(x.score * 100) / 100,
  }));

  const bestMatch = slice.reduce((m, x) => Math.max(m, x.match), -Infinity);
  return {
    books,
    page,
    hasMore: ranked.length > (page + 1) * pageSize,
    storyTypes: storyTypes(profile, ranked),
    needsDiscovery: books.length < pageSize || bestMatch < w.weakMatch,
  };
}
