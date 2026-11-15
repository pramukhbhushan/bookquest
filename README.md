# Book Quest

A pixel-art reading adventure that helps K–5 kids find books they'll love.

- **Sprint 1 (now):** the v0 picture quiz gets real book data (covers, descriptions) and our own recommendation engine, served from a free Supabase backend.
- **Later:** the quiz becomes an explorable RPG. See [plan.md](plan.md) for the architecture and [sprint.md](sprint.md) for the task breakdown. [book-recommendations.md](book-recommendations.md) is the spec for this feature.

```
apps/game/                    the pixel-art RPG (Phaser + Vite + TypeScript)
prototype/index.html          the v0 quiz (single file), now calling the API with a built-in fallback
packages/recs/                recommendation engine: pure TypeScript, no dependencies, unit-tested
supabase/functions/api/       Edge Function: /recommend /authors /books/search /catalog /cover /health
supabase/functions/_shared/   Open Library, Google Books, NYT clients; polite HTTP; caching; discovery
supabase/migrations/          database tables (books, api_cache, discovery_queue)
data/catalog.seed.json        OUR curated catalog: grade bands, genres, tags (edit this by hand)
data/catalog.json             seed + covers/descriptions from the APIs (generated)
scripts/                      catalog import / enrich / push, local dev server
docs/scoring.md               how scoring works and how to tune it
docs/open-questions.md        assumptions and decisions for the team
```

## The game

```bash
npm install          # once (Phaser, Vite, TypeScript, fonts)
npm run game:dev     # → http://localhost:5174
npm run typecheck    # TypeScript check for the game
npm run game:build   # production build in apps/game/dist (static files, host anywhere)
```

**About 2 minutes from Play to books.** Your hero walks a short trail. At each stop a character asks one of the 8 picture questions, and every answer fills the **treasure meter** (+10 points). At the end, the treasure chest opens with 3 books: 🏆 Golden Book, 🤝 Friend's Pick, 🥚 Mystery Egg. Save books to your 🎒 backpack, browse more in the 📚 **Great Library** (tap ⭐ on books you want to read; they steer your next quest), then come back to rate them 👍/👎/🤷 and earn hats. 🔄 starts a new quest any time.

- Questions, characters, and scenery: `apps/game/src/content/trail.ts`
- The game runs fully in the browser with the bundled catalog (no login, nothing sent to a server). Only cover images come from our API.

## Requirements

- **Node.js 24+** (runs TypeScript directly, so there's no build step and nothing to `npm install` for the core).
- For deploying: a free [Supabase](https://supabase.com) account. The Supabase CLI runs through `npx`.

## Quick start (local, no accounts needed)

```bash
npm test          # engine + API tests
npm run dev       # → open the printed URL, e.g. http://localhost:5173/?api=http://localhost:5173/api
```

The dev server runs the same API code as production, using `data/catalog.json` and live Open Library. Open the page **without** `?api=` to see the offline fallback (the prototype's built-in list).

## API keys (all free)

Copy `.env.example` to `.env` and fill in what you have. `.env` is git-ignored. **Never put keys in `prototype/index.html` or any browser code.**

| Variable | Needed? | How to get it |
|---|---|---|
| `OPEN_LIBRARY_CONTACT` | Recommended | Not a key, just a **team** email for the User-Agent, which Open Library asks for. |
| `GOOGLE_BOOKS_API_KEY` | Optional (fills missing covers/descriptions; also adds a second "not for adults" check on discoveries) | [Google Cloud Console](https://console.cloud.google.com/) → create project → *APIs & Services → Library* → enable **Books API** → *Credentials → Create API key*. Restrict the key to the Books API. Free quota is ~1,000 requests/day. |
| `NYT_API_KEY` | Optional | [developer.nytimes.com](https://developer.nytimes.com/) → create an app → enable **Books API**. |
| `GROWNUP_KEY` | For `/books/search` | Any long random string, shared only with grown-ups (temporary until teacher accounts exist). |
| `GAME_ORIGIN` | For deploy | The URL where the game is hosted (CORS), comma-separated if more than one. |
| `LIVE_DISCOVERY` | Leave `false` | `true` lets live Open Library books reach kids. See [docs/open-questions.md](docs/open-questions.md). |
| `SUPABASE_URL`, `SUPABASE_SECRET_KEY` | For `catalog:push` | Supabase Dashboard → Project Settings → API Keys → **Secret keys** (`sb_secret_…`). It's a **secret**: only in `.env`, never in chat or game code. |

## Curating books

1. Edit `data/catalog.seed.json`. Each book has `gradeBands` (`K-1`, `2-3`, `4-5`), one `genre` (`funny adventure fantasy scifi mystery spooky heart sports real`), extra `tags`, optional `famousFor` (the author's best-known book), and `readAlikeAuthors`.
2. **Only books with `"review": "approved"` are ever shown to kids.** New books start as `pending` until a teammate checks them.
3. Run `npm run catalog:enrich` to fetch covers and descriptions (~1 book/second, cached in `.cache/`). It prints which books have no cover, description, or match.
4. Run `npm run catalog:push` to upload to Supabase.

## Deploy (free tier)

Put `SUPABASE_URL`, `SUPABASE_SECRET_KEY`, and a **scoped** `SUPABASE_ACCESS_TOKEN` in `.env`. Create the token at Dashboard → Account → Access Tokens, scoped to this project only, with these permissions: Project Settings (read), Database (read-write), Migrations (read-write), Edge Functions (read-write), Edge Function Secrets (read-write), Projects account-wide (read). Then:

```bash
export SUPABASE_ACCESS_TOKEN=$(grep '^SUPABASE_ACCESS_TOKEN=' .env | cut -d= -f2-)
REF=<your-project-ref>

# 1. tables: run supabase/migrations/*.sql in Dashboard → SQL Editor, or via the Management API
# 2. books
npm run catalog:enrich && npm run catalog:push
# 3. settings (a file with LIVE_DISCOVERY=false, GROWNUP_KEY=…, GAME_ORIGIN=https://<your-game-url>)
npx supabase secrets set --remote=$REF --env-file <that-file> --yes
# 4. API (bundled on Supabase's servers; no Docker needed)
npx supabase functions deploy api --remote=$REF --use-api --no-verify-jwt --yes
# 5. check
curl https://$REF.supabase.co/functions/v1/api/health
```

**Game hosting:** put `prototype/index.html` on **Cloudflare Pages** (free; drag-and-drop the folder, or connect the repo). Then point it at the API in either of two ways: add `<script>window.BOOKQUEST_API="https://<project-ref>.supabase.co/functions/v1/api"</script>` before the main script, or link to `...?api=<that URL>`.

**Free-tier notes:** Supabase pauses a free project after about a week with no traffic. Add a daily ping to `/health` (e.g. a GitHub Actions cron) before a pilot.

## How recommendations work

Short version: answers add points to genres and tags. Books get those points, plus a grade-band bonus, plus favorite-author and read-alike boosts, plus 👍/👎 adjustments. Then a variety re-rank mixes genres. Every pick comes with a kid-language reason. Full details and tuning tips: [docs/scoring.md](docs/scoring.md).

## Privacy (COPPA)

Kids never log in or type anything. The API accepts only known answer IDs, author names from the picker, and book IDs, and it rejects anything else. Nothing about a kid is stored on the server: ratings and books-read live in the kid's own browser (`localStorage`). Covers are proxied through our API, so kids' browsers don't contact Google or Open Library. See plan.md §8 and [docs/open-questions.md](docs/open-questions.md).
