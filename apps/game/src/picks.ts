// Save → recommendation request → treasure-chest loot. Runs entirely in the browser (guest mode).
import { GENRES, openChest, scoreCatalog, type CatalogBook, type Genre, type LootItem, type RatingInput, type RecommendRequest } from "@bookquest/recs";
import { authorName, CATALOG, coverUrl, STOPS } from "./content/trail.ts";
import type { SaveData } from "./systems/save.ts";

export function buildRequest(save: SaveData): RecommendRequest {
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
  return {
    grade: (["K-1", "2-3", "4-5"] as const)[save.grade ?? 1],
    answers,
    favoriteAuthors,
    ratings,
    booksRead: [...save.backpack], // saved books never come back in a later chest
  };
}

export function treasure(save: SaveData, exclude: string[] = [], catalog: CatalogBook[] = CATALOG): LootItem[] {
  return openChest(buildRequest(save), catalog, { history: save.chests, exclude, coverUrl });
}

/** The kid's top 3 story types so far (shown as chips and spoken by Page). */
export function storyTypes(save: SaveData, catalog: CatalogBook[] = CATALOG): Genre[] {
  const { profile } = scoreCatalog(buildRequest(save), catalog);
  return GENRES.filter((g) => (profile.weights[g] ?? 0) > 0)
    .sort((a, b) => profile.weights[b]! - profile.weights[a]!)
    .slice(0, 3);
}

/** Popular books for the kid's grade, for the "Books I love" shelf: authors' famous books first. */
export function shelfBooks(save: SaveData, catalog: CatalogBook[] = CATALOG, n = 9): CatalogBook[] {
  const band = (["K-1", "2-3", "4-5"] as const)[save.grade ?? 1];
  const inBand = catalog.filter((b) => b.gradeBands.includes(band) && b.coverId);
  return [...inBand.filter((b) => b.famousFor), ...inBand.filter((b) => !b.famousFor)].slice(0, n);
}

export function bookById(id: string, catalog: CatalogBook[] = CATALOG) {
  return catalog.find((b) => b.id === id);
}
