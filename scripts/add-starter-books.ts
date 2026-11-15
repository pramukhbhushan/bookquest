// Adds well-known titles to fill genre × grade gaps in data/catalog.seed.json.
// All are review: "pending" — a teammate must confirm grade band, genre and tags, then set "approved".
// Usage: node scripts/add-starter-books.ts   (skips titles already present)
import { readFileSync, writeFileSync } from "node:fs";
import { slugify, splitAuthors } from "../packages/recs/src/index.ts";
import type { CatalogBook, Genre, GradeBand } from "../packages/recs/src/index.ts";

const ADD: [string, string, GradeBand[], Genre, string, string?][] = [
  ["Where the Wild Things Are", "Maurice Sendak", ["K-1"], "adventure", "fantasy"],
  ["We're Going on a Bear Hunt", "Michael Rosen", ["K-1"], "adventure", "nature animals"],
  ["Harold and the Purple Crayon", "Crockett Johnson", ["K-1"], "adventure", "fantasy"],
  ["Flat Stanley", "Jeff Brown", ["2-3"], "adventure", "funny city"],
  ["I Want My Hat Back", "Jon Klassen", ["K-1"], "mystery", "animals funny"],
  ["Cam Jansen and the Mystery of the Stolen Diamonds", "David A. Adler", ["2-3"], "mystery", "city", "osborne"],
  ["Escape from Mr. Lemoncello's Library", "Chris Grabenstein", ["4-5"], "mystery", "school funny", "kinney"],
  ["The Westing Game", "Ellen Raskin", ["4-5"], "mystery", "city"],
  ["The Snowy Day", "Ezra Jack Keats", ["K-1"], "real", "city nature"],
  ["Knuffle Bunny", "Mo Willems", ["K-1"], "real", "city funny heart"],
  ["Froggy Plays Soccer", "Jonathan London", ["K-1"], "sports", "animals funny"],
  ["The Kid Who Only Hit Homers", "Matt Christopher", ["2-3", "4-5"], "sports", "real"],
  ["Because of Winn-Dixie", "Kate DiCamillo", ["4-5"], "heart", "animals real"],
  ["The One and Only Ivan", "Katherine Applegate", ["4-5"], "heart", "animals city"],
  ["Room on the Broom", "Julia Donaldson", ["K-1"], "spooky", "fantasy funny animals"],
  ["The Little Old Lady Who Was Not Afraid of Anything", "Linda Williams", ["K-1"], "spooky", "funny nature"],
];
const NAMES: Record<string, string> = { osborne: "Mary Pope Osborne", kinney: "Jeff Kinney" };

const path = "data/catalog.seed.json";
const books = JSON.parse(readFileSync(path, "utf8")) as CatalogBook[];
const ids = new Set(books.map((b) => b.id));
let added = 0;
for (const [title, author, gradeBands, genre, tags, like] of ADD) {
  const id = slugify(title);
  if (ids.has(id)) continue;
  books.push({
    id, title, author, authors: splitAuthors(author), gradeBands, genre,
    tags: tags.split(" ").filter(Boolean),
    ...(like ? { readAlikeAuthors: like.split(" ").map((k) => NAMES[k]) } : {}),
    review: "pending",
  });
  added++;
}
writeFileSync(path, JSON.stringify(books, null, 2) + "\n");
console.log(`Added ${added} pending books (${books.length} total)`);
