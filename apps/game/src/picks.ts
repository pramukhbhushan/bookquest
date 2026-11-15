// Save → recommendation request → treasure-chest loot and library shelves. Runs entirely in the browser (guest mode).
import {
  GENRES,
  openChest,
  scoreCatalog,
  type CatalogBook,
  type Genre,
  type LootItem,
  type RatingInput,
  type RecommendRequest,
  type Weights,
} from "@bookquest/recs";
import { authorName, CATALOG, coverUrl, STOPS } from "./content/trail.ts";
import type { SaveData } from "./systems/save.ts";

/** How much a "want to read" book (⭐ in the library or 🎒 from the chest) nudges its genre and tags. */
export const INTEREST = { genre: 2, tag: 1, cap: 8 };

const band = (save: SaveData) => (["K-1", "2-3", "4-5"] as const)[save.grade ?? 1];

/** Genre/tag weights from books the kid wants to read but hasn't rated yet. Capped so a few stars can't drown out the answers. */
export function interestWeights(save: SaveData, catalog: CatalogBook[] = CATALOG): Weights {
  const w: Weights = {};
  for (const id of save.backpack) {
    if (save.ratings[id]) continue; // rated books already count through ratings
    const b = catalog.find((x) => x.id === id);
    if (!b) continue;
    w[b.genre] = Math.min(INTEREST.cap, (w[b.genre] ?? 0) + INTEREST.genre);
    for (const t of b.tags) w[t] = Math.min(INTEREST.cap, (w[t] ?? 0) + INTEREST.tag);
  }
  return w;
}

export function buildRequest(save: SaveData, catalog: CatalogBook[] = CATALOG): RecommendRequest {
  const answers: string[] = [];
  const favoriteAuthors: string[] = [];
  for (const s of STOPS) {
    const a = save.answers[s.id];
    if (!a) continue;
    if (s.kind === "answer") answers.push(a);
    if (s.kind === "author") {
      const n = authorName(a);
      if (n) favoriteAuthors.push(n);
    }
  }
  if (save.character) answers.unshift(save.character);
  const ratings: RatingInput[] = [];
  for (const [bookId, v] of Object.entries(save.ratings)) if (v !== "not_read") ratings.push({ bookId, value: v });
  // Books the kid already loves count like a 👍 (and are never recommended back).
  for (const id of save.favorites) if (!save.ratings[id]) ratings.push({ bookId: id, value: "up" });
  const weights = interestWeights(save, catalog);
  return {
    grade: band(save),
    answers,
    ...(Object.keys(weights).length && { weights }),
    favoriteAuthors,
    ratings,
    booksRead: [...save.backpack], // books already in the backpack never come back in a chest
  };
}

export function treasure(save: SaveData, exclude: string[] = [], catalog: CatalogBook[] = CATALOG): LootItem[] {
  return openChest(buildRequest(save, catalog), catalog, { history: save.chests, exclude, coverUrl });
}

/** The kid's top 3 story types so far (shown as chips). */
export function storyTypes(save: SaveData, catalog: CatalogBook[] = CATALOG): Genre[] {
  const { profile } = scoreCatalog(buildRequest(save, catalog), catalog);
  return GENRES.filter((g) => (profile.weights[g] ?? 0) > 0)
    .sort((a, b) => profile.weights[b]! - profile.weights[a]!)
    .slice(0, 3);
}

export interface LibraryBook {
  book: CatalogBook;
  reason: string;
}
export interface LibraryShelf {
  id: string;
  title: string;
  genre?: Genre;
  books: LibraryBook[];
}

/**
 * The Great Library: a "Picked for you" shelf, then one shelf per story type (the kid's favorites first).
 * Shows books in the kid's grade band (and one band away on "Picked for you"). Backpack books show as ⭐.
 */
export function libraryShelves(save: SaveData, catalog: CatalogBook[] = CATALOG, forYouCount = 10): LibraryShelf[] {
  // Score without excluding backpack books, so starred books stay on their shelves.
  const req = { ...buildRequest(save, catalog), booksRead: [] };
  const { scored } = scoreCatalog(req, catalog);
  const rated = new Set(Object.keys(save.ratings));
  const visible = scored.filter((s) => !rated.has(s.book.id) && !save.favorites.includes(s.book.id));
  const byScore = [...visible].sort((a, b) => b.score - a.score || a.index - b.index);

  const lastChest = new Set(save.chests.at(-1)?.bookIds ?? []);
  const forYou = byScore.filter((s) => !lastChest.has(s.book.id) && !save.backpack.includes(s.book.id)).slice(0, forYouCount);
  const shelves: LibraryShelf[] = [
    { id: "for-you", title: "Picked for you", books: forYou.map((s) => ({ book: s.book, reason: s.reason })) },
  ];
  const top = storyTypes(save, catalog);
  const order = [...top, ...GENRES.filter((g) => !top.includes(g))];
  for (const g of order) {
    const books = byScore.filter((s) => s.book.genre === g && s.book.gradeBands.includes(band(save)));
    if (books.length) shelves.push({ id: g, title: g, genre: g, books: books.map((s) => ({ book: s.book, reason: s.playReason })) });
  }
  return shelves;
}

/** Popular books for the kid's grade, for the "Books I love" shelf: authors' famous books first. */
export function shelfBooks(save: SaveData, catalog: CatalogBook[] = CATALOG, n = 9): CatalogBook[] {
  const inBand = catalog.filter((b) => b.gradeBands.includes(band(save)) && b.coverId);
  return [...inBand.filter((b) => b.famousFor), ...inBand.filter((b) => !b.famousFor)].slice(0, n);
}

export function bookById(id: string, catalog: CatalogBook[] = CATALOG) {
  return catalog.find((b) => b.id === id);
}
