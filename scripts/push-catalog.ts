// Upload data/catalog.json into the Supabase `books` table (upsert by id).
//   npm run catalog:push
// Needs SUPABASE_URL and SUPABASE_SECRET_KEY (sb_secret_…) in .env. The secret key is a secret:
// keep it in .env (git-ignored), never in game code.
import { readFileSync } from "node:fs";
import type { CatalogBook } from "../packages/recs/src/index.ts";
import { supabaseAuthHeaders } from "../supabase/functions/_shared/cache.ts";

const url = process.env.SUPABASE_URL;
const key = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) {
  console.error("Set SUPABASE_URL and SUPABASE_SECRET_KEY in .env first.");
  process.exit(1);
}

const books = JSON.parse(readFileSync("data/catalog.json", "utf8")) as CatalogBook[];
const rows = books.map((b) => ({
  id: b.id,
  title: b.title,
  author: b.author,
  authors: b.authors,
  grade_bands: b.gradeBands,
  genre: b.genre,
  tags: b.tags,
  famous_for: Boolean(b.famousFor),
  read_alike_authors: b.readAlikeAuthors ?? [],
  ol_work_key: b.olWorkKey ?? null,
  cover_id: b.coverId ?? null,
  google_cover: b.googleCover ?? null,
  isbn: b.isbn ?? null,
  description: b.description ?? null,
  review: b.review ?? "pending",
  updated_at: new Date().toISOString(),
}));

const res = await fetch(`${url}/rest/v1/books?on_conflict=id`, {
  method: "POST",
  headers: {
    ...supabaseAuthHeaders(key),
    "Content-Type": "application/json",
    Prefer: "resolution=merge-duplicates,return=minimal",
  },
  body: JSON.stringify(rows),
});
if (!res.ok) {
  console.error(`Upload failed: ${res.status} ${await res.text()}`);
  process.exit(1);
}
console.log(`Upserted ${rows.length} books (${rows.filter((r) => r.review === "approved").length} approved).`);
