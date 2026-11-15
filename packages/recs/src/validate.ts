import { answerEffect, AUTHOR_KEYS } from "./answers.ts";
import { isGenre, TAG_PATTERN, toGradeBand } from "./taxonomy.ts";
import type { RatingInput, RecommendRequest, Weights } from "./types.ts";

/**
 * Strict allow-list parsing for POST /recommend.
 * COPPA: unknown fields and free-form text are rejected, so nothing a kid could type gets in.
 */
export type Parsed<T> = { ok: true; value: T } | { ok: false; error: string };

const ID = /^[a-z0-9][a-z0-9:_.-]{0,79}$/i;
const NAME = /^[\p{L}\p{M} .'’-]{1,80}$/u;
const ALLOWED = new Set(["grade", "answers", "weights", "favoriteAuthors", "booksRead", "ratings", "page", "pageSize"]);
const RATING_ALLOWED = new Set(["bookId", "value", "title", "genre", "tags", "authors"]);

function fail(error: string): Parsed<never> {
  return { ok: false, error };
}

function arr(x: unknown, max: number, name: string): unknown[] | string {
  if (x === undefined) return [];
  if (!Array.isArray(x)) return `${name} must be an array`;
  if (x.length > max) return `${name} has more than ${max} items`;
  return x;
}

export function parseRecommendRequest(input: unknown): Parsed<RecommendRequest> {
  if (!input || typeof input !== "object" || Array.isArray(input)) return fail("body must be a JSON object");
  const o = input as Record<string, unknown>;
  for (const k of Object.keys(o)) if (!ALLOWED.has(k)) return fail(`unknown field: ${k}`);

  const grade = toGradeBand(o.grade);
  if (!grade) return fail("grade must be K-1, 2-3, 4-5 (or 0, 1, 2)");

  const answers = arr(o.answers, 20, "answers");
  if (typeof answers === "string") return fail(answers);
  for (const a of answers) if (typeof a !== "string" || !answerEffect(a)) return fail(`unknown answer: ${String(a).slice(0, 40)}`);

  let weights: Weights | undefined;
  if (o.weights !== undefined) {
    if (!o.weights || typeof o.weights !== "object" || Array.isArray(o.weights)) return fail("weights must be an object");
    const entries = Object.entries(o.weights as Record<string, unknown>);
    if (entries.length > 40) return fail("weights has more than 40 keys");
    weights = {};
    for (const [k, v] of entries) {
      if (!isGenre(k) && !TAG_PATTERN.test(k)) return fail(`bad weight key: ${k.slice(0, 40)}`);
      if (typeof v !== "number" || !Number.isFinite(v) || Math.abs(v) > 20) return fail(`bad weight for ${k}`);
      weights[k] = v;
    }
  }

  const favs = arr(o.favoriteAuthors, 10, "favoriteAuthors");
  if (typeof favs === "string") return fail(favs);
  const favoriteAuthors: string[] = [];
  for (const a of favs) {
    if (typeof a !== "string") return fail("favoriteAuthors must be strings");
    if (a === "none") continue; // "I'm not sure yet"
    const name = AUTHOR_KEYS[a] ?? a; // accept prototype keys ("pilkey") or names
    if (!NAME.test(name)) return fail("bad author name");
    favoriteAuthors.push(name);
  }

  const read = arr(o.booksRead, 200, "booksRead");
  if (typeof read === "string") return fail(read);
  for (const id of read) if (typeof id !== "string" || !ID.test(id)) return fail("bad book id in booksRead");

  const rs = arr(o.ratings, 200, "ratings");
  if (typeof rs === "string") return fail(rs);
  const ratings: RatingInput[] = [];
  for (const r of rs) {
    if (!r || typeof r !== "object") return fail("bad rating");
    const x = r as Record<string, unknown>;
    for (const k of Object.keys(x)) if (!RATING_ALLOWED.has(k)) return fail(`unknown rating field: ${k}`);
    if (typeof x.bookId !== "string" || !ID.test(x.bookId)) return fail("bad rating bookId");
    if (x.value !== "up" && x.value !== "down") return fail("rating value must be up or down");
    if (x.genre !== undefined && !isGenre(x.genre)) return fail("bad rating genre");
    if (x.title !== undefined && (typeof x.title !== "string" || x.title.length > 160)) return fail("bad rating title");
    const tags = arr(x.tags, 20, "rating tags");
    if (typeof tags === "string") return fail(tags);
    if (!tags.every((t) => typeof t === "string" && TAG_PATTERN.test(t))) return fail("bad rating tag");
    const authors = arr(x.authors, 5, "rating authors");
    if (typeof authors === "string") return fail(authors);
    if (!authors.every((a) => typeof a === "string" && NAME.test(a))) return fail("bad rating author");
    ratings.push({
      bookId: x.bookId,
      value: x.value,
      ...(x.title !== undefined && { title: x.title as string }),
      ...(x.genre !== undefined && { genre: x.genre }),
      ...(tags.length && { tags: tags as string[] }),
      ...(authors.length && { authors: authors as string[] }),
    });
  }

  const int = (v: unknown, min: number, max: number) =>
    v === undefined ? undefined : typeof v === "number" && Number.isInteger(v) && v >= min && v <= max ? v : NaN;
  const page = int(o.page, 0, 100);
  const pageSize = int(o.pageSize, 1, 12);
  if (Number.isNaN(page)) return fail("page must be an integer 0–100");
  if (Number.isNaN(pageSize)) return fail("pageSize must be an integer 1–12");

  return {
    ok: true,
    value: {
      grade,
      answers: answers as string[],
      ...(weights && { weights }),
      favoriteAuthors,
      booksRead: read as string[],
      ratings,
      ...(page !== undefined && { page }),
      ...(pageSize !== undefined && { pageSize }),
    },
  };
}
