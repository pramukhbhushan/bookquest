// Live "New discovery" picks from Open Library, with stricter kid-safety than the subject filter alone.
//
// Safety model (see docs/open-questions.md):
//  - Kids normally see ONLY curated books with review === "approved".
//  - Live discovery is OFF unless LIVE_DISCOVERY=true. When off, candidates are only queued for a human to review.
//  - When on, a candidate must: have a juvenile/children subject, hit no adult subject,
//    and (if a Google key is set) be NOT_MATURE on Google Books.
import { GENRES, normAuthor, type CatalogBook, type Genre, type GradeBand, type RecommendedBook } from "../../../packages/recs/src/index.ts";
import { GENRE_SUBJECT, GoogleBooks, isKidSubjects, OpenLibrary, type OlDoc } from "./books.ts";

export interface DiscoveryDeps {
  ol: OpenLibrary;
  google: GoogleBooks;
  catalog: CatalogBook[];
  coverUrl: (coverId: number) => string;
  /** Called with every safe candidate so a curator can review it later. */
  enqueueForReview?: (doc: OlDoc, genre: Genre) => Promise<void>;
}

export async function findDiscoveries(
  deps: DiscoveryDeps,
  genre: Genre,
  grade: GradeBand,
  exclude: Set<string>,
  opts: { liveToKids: boolean; max?: number },
): Promise<RecommendedBook[]> {
  const docs = await deps.ol.subjectBooks(GENRE_SUBJECT[genre], 30);
  const known = new Set(deps.catalog.map((b) => `${normAuthor(b.title)}|${normAuthor(b.authors[0] ?? "")}`));
  const out: RecommendedBook[] = [];
  for (const d of docs) {
    if (out.length >= (opts.max ?? 1)) break;
    const id = `ol:${d.key.replace("/works/", "")}`;
    if (exclude.has(id) || !d.cover_i || !d.author_name?.length) continue;
    if (known.has(`${normAuthor(d.title)}|${normAuthor(d.author_name[0])}`)) continue;
    if (!isKidSubjects(d.subject)) continue;
    if (deps.google.enabled) {
      const g = await deps.google.lookup(d.title, d.author_name[0]).catch(() => undefined);
      if (!g) continue; // not found or not NOT_MATURE → skip
    }
    await deps.enqueueForReview?.(d, genre).catch(() => {});
    if (!opts.liveToKids) continue;
    out.push({
      id,
      title: d.title,
      author: d.author_name.join(" & "),
      coverUrl: deps.coverUrl(d.cover_i),
      genre,
      gradeBands: [grade], // unknown for live results; we assume the kid's band
      reason: "New discovery!",
      source: "discovery",
      score: 0,
    });
  }
  return out;
}

export function isValidGenre(g: unknown): g is Genre {
  return typeof g === "string" && (GENRES as readonly string[]).includes(g);
}
