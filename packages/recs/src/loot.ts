// Treasure-chest loot (plan.md §4.2 step 3): three slots, each with a different job.
//   golden  – best match overall
//   friend  – an author/series the kid likes (or a read-alike), else a strong pick in a different genre
//   mystery – exploration: a genre the kid hasn't shown much interest in yet, not shown recently
import { scoreCatalog, type EngineOptions, type Scored } from "./engine.ts";
import { GENRE_INFO, GENRES, normAuthor, type Genre } from "./taxonomy.ts";
import type { CatalogBook, RecommendedBook, RecommendRequest } from "./types.ts";

export type LootSlot = "golden" | "friend" | "mystery";
export const LOOT_SLOTS: LootSlot[] = ["golden", "friend", "mystery"];

export interface PastChest {
  bookIds: string[];
  genres: Genre[];
}

export interface LootItem {
  slot: LootSlot;
  book: RecommendedBook;
}

export interface LootOptions extends EngineOptions {
  /** Earlier chests, oldest first. Books from the last 3 are not repeated. */
  history?: PastChest[];
  /** Extra books to leave out (e.g. the chest's current books when rerolling a slot). */
  exclude?: string[];
}

const RECENT_CHESTS = 3;

export function openChest(req: RecommendRequest, catalog: CatalogBook[], opts: LootOptions = {}): LootItem[] {
  const { scored, profile } = scoreCatalog(req, catalog, opts);
  const history = opts.history ?? [];
  const recent = history.slice(-RECENT_CHESTS);
  const recentIds = new Set(recent.flatMap((c) => c.bookIds));
  const extra = new Set(opts.exclude ?? []);
  const recentGenres = history.slice(-2).flatMap((c) => c.genres);

  let pool = scored.filter((s) => !recentIds.has(s.book.id) && !extra.has(s.book.id));
  if (pool.length < 3) pool = scored.filter((s) => !extra.has(s.book.id)); // small catalog: allow repeats over empty slots

  // Diversity across chests: genres picked a lot lately count less, unless the kid really loves them.
  const genreWeight = (g: Genre) => profile.weights[g] ?? 0;
  const adjusted = (s: Scored) => {
    const seen = recentGenres.filter((g) => g === s.book.genre).length;
    return s.score - seen * (genreWeight(s.book.genre) > 10 ? 1 : 3);
  };
  const byAdjusted = [...pool].sort((a, b) => adjusted(b) - adjusted(a) || a.index - b.index);

  const taken = new Set<string>();
  const authorsTaken = new Set<string>();
  const take = (s: Scored) => {
    taken.add(s.book.id);
    for (const a of s.book.authors) authorsTaken.add(normAuthor(a));
  };
  const free = (s: Scored) => !taken.has(s.book.id) && !s.book.authors.some((a) => authorsTaken.has(normAuthor(a)));

  const out: { slot: LootSlot; s: Scored; reason?: string }[] = [];

  // 1. Golden: best match to the kid's own answers/play. Author boosts are the friend slot's job.
  const golden = [...pool].sort((a, b) => adjusted(b) - b.authorBoost - (adjusted(a) - a.authorBoost) || a.index - b.index)[0];
  if (golden) {
    take(golden);
    out.push({ slot: "golden", s: golden, reason: golden.playReason });
  }

  // 2. Friend's pick: liked author, read-alike, or an author the kid rated 👍.
  const likes = (b: CatalogBook) =>
    b.authors.some((a) => profile.favoriteAuthors.has(normAuthor(a)) || (profile.authorPoints.get(normAuthor(a)) ?? 0) > 0) ||
    (b.readAlikeAuthors ?? []).some((a) => profile.favoriteAuthors.has(normAuthor(a)));
  const friend =
    byAdjusted.find((s) => free(s) && likes(s.book)) ??
    byAdjusted.find((s) => free(s) && s.book.genre !== golden?.book.genre);
  if (friend) {
    take(friend);
    out.push({ slot: "friend", s: friend });
  }

  // 3. Mystery egg: a low-interest genre not used in this chest, rotating away from recent mystery picks.
  const usedNow = new Set(out.map((o) => o.s.book.genre));
  const recentMystery = new Set(recent.flatMap((c) => c.genres.slice(2, 3)));
  const ranked = [...GENRES].sort((a, b) => genreWeight(b) - genreWeight(a) || GENRES.indexOf(a) - GENRES.indexOf(b));
  const lowHalf = ranked.slice(Math.floor(ranked.length / 2));
  const genreOrder = [
    ...lowHalf.filter((g) => !recentMystery.has(g)),
    ...lowHalf.filter((g) => recentMystery.has(g)),
    ...ranked.slice(0, Math.floor(ranked.length / 2)).reverse(),
  ].filter((g) => !usedNow.has(g));
  let mystery: Scored | undefined;
  for (const g of genreOrder) {
    // Within the new genre, prefer books that share the kid's other tastes (tags), not the genre itself.
    const cands = pool.filter((s) => free(s) && s.book.genre === g).sort((a, b) => b.match - genreWeight(g) - (a.match - genreWeight(g)) || a.index - b.index);
    if (cands[0]) {
      mystery = cands[0];
      break;
    }
  }
  mystery ??= byAdjusted.find(free);
  if (mystery) {
    take(mystery);
    out.push({ slot: "mystery", s: mystery, reason: `A new kind of story to try: ${GENRE_INFO[mystery.book.genre].name}!` });
  }

  const coverUrl = opts.coverUrl ?? (() => null);
  return out.map(({ slot, s, reason }) => ({
    slot,
    book: {
      id: s.book.id,
      title: s.book.title,
      author: s.book.author,
      coverUrl: coverUrl(s.book),
      genre: s.book.genre,
      gradeBands: s.book.gradeBands,
      reason: reason ?? s.reason,
      source: "catalog",
      score: Math.round(s.score * 100) / 100,
    },
  }));
}
