// Shared vocabulary for books, quiz answers, and (later) RPG zones/NPCs/items.
// IDs match the v0 prototype (prototype/index.html) so its data imports unchanged.
// Plain TypeScript with no enums, so it runs under Node's type stripping and in Deno.

export const GENRES = ["funny", "adventure", "fantasy", "scifi", "mystery", "spooky", "heart", "sports", "real"] as const;
export type Genre = (typeof GENRES)[number];

/** Display name + chip color (from the prototype). */
export const GENRE_INFO: Record<Genre, { name: string; color: string }> = {
  funny: { name: "Funny", color: "#ff7a2a" },
  adventure: { name: "Adventure", color: "#2f9e6a" },
  fantasy: { name: "Fantasy", color: "#7a4cf0" },
  scifi: { name: "Science & Space", color: "#2a7fd6" },
  mystery: { name: "Mystery", color: "#4a4a8a" },
  spooky: { name: "Spooky", color: "#3a3550" },
  heart: { name: "Heartwarming", color: "#e8456b" },
  sports: { name: "Sports", color: "#d6452a" },
  real: { name: "Real Life", color: "#b8860b" },
};

export const GRADE_BANDS = ["K-1", "2-3", "4-5"] as const;
export type GradeBand = (typeof GRADE_BANDS)[number];

/** Extra tags used in the prototype catalog. Books may use new tags; keep them lowercase single words. */
export const KNOWN_TAGS = [
  "animals", "ocean", "mountains", "nature", "city", "royal", "hero", "school", "food", "dragons",
] as const;

export const TAG_PATTERN = /^[a-z][a-z0-9_]{0,31}$/;

export function isGenre(x: unknown): x is Genre {
  return typeof x === "string" && (GENRES as readonly string[]).includes(x);
}

export function isGradeBand(x: unknown): x is GradeBand {
  return typeof x === "string" && (GRADE_BANDS as readonly string[]).includes(x);
}

export function bandIndex(band: GradeBand): number {
  return GRADE_BANDS.indexOf(band);
}

/** Accepts a band ("2-3"), a band index as the prototype stores it (0|1|2), or "K". */
export function toGradeBand(grade: unknown): GradeBand | null {
  if (isGradeBand(grade)) return grade;
  if (grade === "K" || grade === "k") return "K-1";
  if (typeof grade === "number" && Number.isInteger(grade) && grade >= 0 && grade < GRADE_BANDS.length) {
    return GRADE_BANDS[grade];
  }
  return null;
}

/** Normalize author names so "Dav  Pilkey" and "dav pilkey" match. */
export function normAuthor(name: string): string {
  return name
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

/** "Shannon Hale & Dean Hale" → ["Shannon Hale", "Dean Hale"]. */
export function splitAuthors(s: string): string[] {
  return s.split(/\s*(?:&|\band\b)\s*/).map((x) => x.trim()).filter(Boolean);
}

export function slugify(s: string): string {
  return normAuthor(s).replace(/ /g, "-").slice(0, 64);
}
