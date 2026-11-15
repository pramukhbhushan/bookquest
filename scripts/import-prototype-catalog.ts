// One-time import: prototype/index.html RAW book list → data/catalog.seed.json
// Usage: node scripts/import-prototype-catalog.ts
// The seed file is ours to edit by hand afterwards; rerunning overwrites it (asks for --force if it exists).
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { AUTHOR_KEYS, GRADE_BANDS, isGenre, slugify, splitAuthors } from "../packages/recs/src/index.ts";
import type { CatalogBook } from "../packages/recs/src/index.ts";

const OUT = "data/catalog.seed.json";
if (existsSync(OUT) && !process.argv.includes("--force")) {
  console.error(`${OUT} exists. Rerun with --force to overwrite hand edits.`);
  process.exit(1);
}

const html = readFileSync("prototype/index.html", "utf8");
const m = html.match(/const RAW=(\[[\s\S]*?\n\]);/);
if (!m) throw new Error("Could not find `const RAW=[...]` in prototype/index.html");
const raw = JSON.parse(m[1]) as [string, string, number[], string, string?, string?, string?, number?][];

const seen = new Set<string>();
const books: CatalogBook[] = raw.map(([title, author, bands, genre, tags = "", authorKey = "", likeKeys = "", flagship]) => {
  if (!isGenre(genre)) throw new Error(`Unknown genre ${genre} for ${title}`);
  const id = slugify(title);
  if (seen.has(id)) throw new Error(`Duplicate id ${id}`);
  seen.add(id);
  const readAlikeAuthors = likeKeys.split(" ").filter(Boolean).map((k) => AUTHOR_KEYS[k] ?? k);
  return {
    id,
    title,
    author,
    authors: splitAuthors(author),
    gradeBands: bands.map((b) => GRADE_BANDS[b]),
    genre,
    tags: tags.split(" ").filter(Boolean),
    ...(flagship ? { famousFor: true } : {}),
    ...(readAlikeAuthors.length ? { readAlikeAuthors } : {}),
    // Team-picked for the prototype, so approved; keep the author-key link for the Q8 picker
    review: "approved" as const,
    ...(authorKey && !AUTHOR_KEYS[authorKey] ? { note: `unknown author key ${authorKey}` } : {}),
  };
});

writeFileSync(OUT, JSON.stringify(books, null, 2) + "\n");
console.log(`Wrote ${books.length} books to ${OUT}`);
