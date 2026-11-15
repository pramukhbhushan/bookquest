import type { Genre, GradeBand } from "./taxonomy.ts";

export interface CatalogBook {
  id: string;
  title: string;
  /** Display string as written on the cover, e.g. "Shannon Hale & Dean Hale". */
  author: string;
  /** Individual author names, used for matching. */
  authors: string[];
  /** A book can fit more than one band (the prototype allows this). */
  gradeBands: GradeBand[];
  genre: Genre;
  /** Extra tags (the genre is not repeated here). */
  tags: string[];
  /** This is the author's best-known book. Skip it for kids who picked this author, since they've probably read it. */
  famousFor?: boolean;
  /** Authors whose fans would likely enjoy this book ("read-alikes" we linked by hand). */
  readAlikeAuthors?: string[];
  /** Title to search the book APIs with, when it differs from the display title. */
  searchTitle?: string;
  // Filled in by enrichment (scripts/enrich-catalog.ts):
  olWorkKey?: string;
  coverId?: number;
  /** Google Books thumbnail, used only when Open Library has no cover. */
  googleCover?: string;
  isbn?: string;
  description?: string;
  review?: "pending" | "approved";
}

/** Weights keyed by genre ID or tag; genres and tags share one namespace, as in the prototype. */
export type Weights = Record<string, number>;

/** What a quiz answer (or, later, an RPG event) contributes to the kid's profile. */
export interface AnswerEffect {
  /** Shown as: Because you picked “<label>”. */
  label: string;
  weights: Weights;
}

export interface RatingInput {
  bookId: string;
  value: "up" | "down";
  /** For books not in our catalog (discoveries), the client copies these from the earlier response. */
  title?: string;
  genre?: Genre;
  tags?: string[];
  authors?: string[];
}

/** A gameplay source for kid-language reasons: "Because you <phrase>". Client-side only (never accepted by the server). */
export interface ReasonHint {
  phrase: string; // e.g. "explored Dragon Mountain"
  weights: Weights;
}

export interface RecommendRequest {
  grade: GradeBand;
  hints?: ReasonHint[];
  /** Answer IDs, e.g. ["juno", "beach", "royals", "dragon", "cake", "laugh"]. */
  answers?: string[];
  /** Direct genre/tag weights, for callers that don't use quiz answers (e.g. the RPG later). */
  weights?: Weights;
  favoriteAuthors?: string[];
  /** Book IDs the kid has read; never recommended again. */
  booksRead?: string[];
  ratings?: RatingInput[];
  page?: number;
  pageSize?: number;
}

export interface RecommendedBook {
  id: string;
  title: string;
  author: string;
  coverUrl: string | null;
  genre: Genre;
  gradeBands: GradeBand[];
  reason: string;
  source: "catalog" | "discovery";
  score: number;
}

export interface RecommendResult {
  books: RecommendedBook[];
  page: number;
  hasMore: boolean;
  /** The kid's top 3 genres ("Your story types" chips). */
  storyTypes: Genre[];
  /** True when this page has weak or too few matches, so the backend may add a live "New discovery". */
  needsDiscovery: boolean;
}
