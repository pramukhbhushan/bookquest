# Book Quest: Sprint Breakdown

Source docs: [plan.md](plan.md) (overall architecture and the RPG roadmap) and [book-recommendations.md](book-recommendations.md) (the spec for the recommendation feature).

## Decisions made (2026-11-14)

| Question | Decision |
|---|---|
| What comes first? | **Spec first, RPG later.** Sprint 1 ships book-recommendations.md on top of the existing quiz. Sprints 2–4 turn the quiz into the RPG from plan.md and reuse the same engine and catalog. |
| Backend | **Supabase from day 1.** Postgres for the catalog and API cache, plus one Edge Function named `api` that serves the spec's routes (`/functions/v1/api/recommend`, etc.). The spec asked for Node.js. The engine is plain TypeScript, so it runs in both Node (for tests and scripts) and Deno (in Edge Functions). |
| Genre list | Use the **spec's 9 genres** (funny, adventure, fantasy, science & space, mystery, spooky, heartwarming, sports, real life). This replaces the 12-genre list in plan.md §3.2. |
| Live Open Library "discovery" search | **Allowed, but only from the backend.** The kid's browser never calls openlibrary.org or Google. Covers go through our backend or our storage, so third parties never see a child's IP. This resolves the conflict between plan.md §7 ("no runtime lookups") and the spec. |
| Prototype | Received (`prototype/index.html`). Its 9 genres, tags, 8 questions, and 58 books are imported unchanged. |
| Kid safety | Kids only see `approved` books. Live discovery is **off by default**: candidates are queued in `discovery_queue` for human review (see docs/open-questions.md). |

Status key: ✅ done · 🔨 in progress · ⬜ not started · ⏳ blocked

---

## Sprint 1: Real book data + our recommendation engine (2 weeks)

**Sprint goal:** The existing quiz ends with real books (real covers, descriptions, and a reason for each pick in kid language), chosen by our own engine from a curated catalog. It still works offline if the backend is down.

### S1-1 Repo scaffold ✅
1. `git init`, add `.gitignore` (node_modules, .env, supabase/.temp, .cache).
2. Root `package.json` with npm workspaces: `packages/*`, plus scripts: `test`, `catalog:enrich`, `catalog:build`.
3. Folder layout:
   ```
   packages/recs/        # pure-TS engine, taxonomy, types, tests (no dependencies)
   supabase/migrations/  # SQL
   supabase/functions/api/  # Edge Function router + book API clients
   scripts/              # catalog enrich + build scripts (Node 24, no deps)
   data/                 # catalog.seed.json (curated by us) + catalog.json (built)
   prototype/            # existing quiz HTML (⏳ from team)
   ```
4. Write the README skeleton (setup, keys, run, deploy). Finish it in S1-10.

**Done when:** `npm test` runs (with zero tests) and the folder layout exists.

### S1-2 Taxonomy + types ✅
1. `packages/recs/src/taxonomy.ts`: the 9 genres, grade bands (`K-1`, `2-3`, `4-5`), a starter list of extra tags, and kid-language labels for each genre.
2. `packages/recs/src/types.ts`: `CatalogBook`, `RecommendRequest`, `RecommendResponse`, `RecommendedBook`, `Rating`, `AnswerWeights`.
3. `packages/recs/src/answers.ts`: map each quiz answer ID to genre/tag weights. ⏳ The exact answer IDs come from the prototype, so start with placeholder IDs and swap them in later.

**Done when:** the types compile under Node's type stripping, and the answer map covers all 8 questions × options (⏳).

### S1-3 Recommendation engine (`packages/recs`) ✅
1. **Build the profile:** answers + optional direct weights → `genreScore`, `tagScore`. Ratings add to or subtract from the genre, tags, and author (👍 +, 👎 −).
2. **Grade filter:** exact band = no penalty, one band away = small penalty, two bands away = excluded.
3. **Exclusions:** books already read and books already rated.
4. **Score:** genre match + tag match + favorite-author boost + read-alike boost + rating adjustments − grade penalty. All weights live in one `DEFAULT_WEIGHTS` object.
5. **Favorite authors:** boost other books by the author and the read-alikes we linked to them. **Skip the author's most famous book** (`famousFor` flag in the catalog).
6. **Variety rerank:** greedy pick with a penalty for repeating a genre. A page of 3 never has 3 of the same genre, if any alternatives exist.
7. **Paging ("See more books"):** `page` parameter, with a stable order so page 2 never repeats page 1.
8. **Reasons:** a kid-language string for each pick ("Because you picked the dragon's cliff", "Because you liked Dav Pilkey", "A new kind of adventure to try!").
9. Return `{ books: [{id, title, authors, coverUrl, genre, reason, source}], page, hasMore }`.

**Done when:** the S1-4 tests pass.

### S1-4 Engine tests (node:test, no dependencies) ✅ (19 engine tests; 42 total with API tests)
Test cases:
1. Grade filter: never returns a book two bands away, and ranks an exact-band book above an otherwise equal book one band away.
2. Favorite author: books by that author and their read-alikes rise to the top, and the author's most famous book is skipped.
3. Variety: a profile that only likes fantasy still gets at least 2 genres in a page of 3.
4. Ratings: 👍 on a book raises same-genre and same-author books, 👎 lowers them, and rated or read books never appear.
5. Paging: page 1 and page 2 share no books.
6. Reasons: every returned book has a non-empty reason.
7. Determinism: the same input gives the same output.

**Done when:** `npm test` is green.

### S1-5 Curated seed catalog 🔨 (58 prototype books approved, 16 starter books pending review)
1. ⏳ Copy every book from the prototype into `data/catalog.seed.json`.
2. Add a starter set of well-known K–5 titles so each genre × grade band has at least 3 books. Mark them `"review": "pending"` for a teammate to check.
3. Each entry gets: `id`, `title`, `authors`, `gradeBand`, `genre`, `tags`, optional `famousFor`, `readAlikeAuthors`, `isbn` (optional).
4. Teammate review: confirm the grade band, genre, and tags, then set `"review": "approved"`.

**Done when:** at least 27 approved books exist (9 genres × 3 bands), and prototype books are included.

### S1-6 Book API clients (backend, shared Node/Deno TS) ✅
1. `openLibrary.ts`: `searchBooks(q)`, `searchBySubject(subject)`, `authorWorks(name)`, `lookupByTitleAuthor()`, cover URL builder. Sends `User-Agent: BookQuest/0.1 (<team email>)`.
2. `googleBooks.ts`: `lookupByIsbn` and `lookupByTitleAuthor`, used only to fill gaps. Drop anything whose `maturityRating !== "NOT_MATURE"`. The API key comes from an env var.
3. `nyt.ts` (optional): children's best-seller lists. The key comes from an env var. If no key is set, it is skipped.
4. `http.ts`: a 1 request/second queue per host, retries with exponential backoff and jitter on 429/5xx (5 tries), and a 10 s timeout.
5. `cache.ts`: an in-memory LRU, then the Postgres `api_cache` table, with a TTL per source (search 7 days, works/authors 30 days, NYT 7 days).
6. Kid filter for live results: keep only results whose subjects include "juvenile fiction" or "children".

**Done when:** a unit test with a mocked `fetch` covers retry, the kid filter, and the maturity filter. A manual run against the live API returns covers.

### S1-7 Catalog enrichment script ✅
1. `scripts/enrich-catalog.ts`: for each seed book, look up Open Library (title + author) to get the work key, cover ID, description, and subjects. If anything is missing, try Google Books.
2. Write `data/catalog.json` (seed + enrichment) and keep a local `.cache/` so reruns are free.
3. Never overwrite curated fields (grade band, genre, tags).
4. Print a report listing books with no cover, no description, or no match.

**Done when:** `npm run catalog:enrich` produces catalog.json with covers for at least 90% of books.

### S1-8 Supabase backend ✅ (live 2026-11-14 at `https://rzwnmlzfmkkmieecslsx.supabase.co/functions/v1/api`)
1. Migration `0001_catalog.sql`: tables `books` (curated + enriched fields) and `api_cache`. RLS is on, and only the service role writes.
2. Edge Function `api` with a router:
   - `POST /recommend`: validate the input (allow-listed fields only, no free text), load the catalog (DB, with the bundled `catalog.json` as fallback), run the engine, and add up to 1 "New discovery" result from live Open Library if the matches are weak.
   - `GET /authors?name=`: kid-filtered books by an author (catalog first, then Open Library).
   - `GET /books/search?q=`: for grown-ups only. Requires an adult JWT, or a shared `GROWNUP_KEY` until auth exists.
   - `GET /catalog`: the curated list with tags.
   - `GET /health`: `{ ok, catalogCount, cache: {...} }`.
   - `GET /cover?id=`: proxies and caches cover images so kid browsers never call openlibrary.org.
3. CORS limited to our game origin. Responses carry `Cache-Control` where safe.
4. Seed script: load catalog.json into `books`.
5. Needs a Supabase project. **Ask the team before creating it**, then use `npx supabase link` and `npx supabase functions deploy api`.

**Done when:** `curl /functions/v1/api/health` is OK on the deployed project, and `/recommend` returns 3 books with covers and reasons.

### S1-9 Hook up the quiz front end 🔨 (steps 1–4 and 7 done; 5–6 need a UI decision)
1. Collect the answer IDs the kid picks (no change to the visible UI, points, or progress bar).
2. At quest end, call `POST /recommend`. Show a pixel-style "searching the library…" loading screen (an animated sprite, with audio cue optional).
3. On timeout (6 s) or error, fall back to the built-in list (the prototype's current behavior).
4. Show the reason under each cover. Add a big "See more books" button (`page + 1`).
5. Favorite author: a cover grid of authors' famous books ("Tap a book you loved!"), so kids never type.
6. Ratings: a "Read one of these?" screen with 👍/👎 tap targets ≥ 64 px. Ratings are stored in `localStorage` and sent with the next `/recommend`.
7. Save everything in the kid's own browser (localStorage), and nothing on the server.

**Done when:** the full flow works on Chrome (Chromebook), Safari (iPad), and a phone, including with the backend off.

### S1-10 Docs + wrap-up 🔨 (README, scoring.md, open-questions.md written; demo/retro left)
1. README: get the keys (Google Books, NYT), create the Supabase project, `.env`, run locally, run the tests, deploy (functions + static hosting on Cloudflare Pages).
2. `docs/scoring.md`: how each weight works and how to tune it.
3. `docs/open-questions.md`: everything assumed or undecided.
4. Sprint demo + retro.

---

## Sprint 2: RPG foundation ✅
*(plan.md §9.2, weeks 1–2). Code: `apps/game/`. Run with `npm run game:dev`.*

**Decisions made this sprint**
- **Maps are built in code, not Tiled (for now).** Zones are rectangles in `apps/game/src/content/world.ts`, and `world/buildMap.ts` turns them into tiles. All art is drawn in code like the prototype, so there are no image files. Switch to Tiled later if designers want to paint maps by hand.
- **One connected world instead of separate screens:** a hub with the Great Library in the middle and 5 zones around it, each a similar walk from the start. This fits the "one continuous adventure" feedback, and a test checks the distances.
- **UI is HTML over the game canvas** (dialogue, picture cards, HUD), so tap targets are big and screen readers work. It uses the prototype's styles.
- **Fonts are bundled with the game** (`@fontsource`), so kids' browsers no longer contact Google Fonts. This fixes that COPPA item for the game.
- **Voice:** recorded lines if they exist (`systems/audio.ts → RECORDED`, empty for now), otherwise the device's built-in voice, **on-device voices only**. Recording real voice lines is still open.

### S2-1 Phaser + Vite + TS skeleton ✅
1. `apps/game` workspace: Phaser 3.90, Vite 6, TypeScript strict; `npm run typecheck`, `npm run game:build`.
2. Pixel-perfect scaling: `pixelArt`, `Scale.RESIZE`, integer camera zoom (2× on phones, up to 5× on big screens).
3. Scenes: `BootScene` (turns drawings into textures) → `WorldScene` (map, movement, NPCs, items). Story logic lives in `game.ts`.

### S2-2 Map + tap-to-move ✅
1. Hub + library + 5 zones + forest trails, built from `content/world.ts`.
2. Tap to walk (easystar.js pathfinding), arrow keys or WASD to step, Space/Enter to talk.
3. Tapping near an NPC walks next to them and starts talking. NPCs have a generous 3×3-tile tap area.
4. Walking resumes on its own after a pop-up (zone welcome, item found).

### S2-3 Five zones ✅
Dragon Mountain, Space Dock, Mystery Swamp, Sports Arena, and Funny Town. Each has its own ground, border, and decorations, plus genre tags, a welcome line from Page, an NPC, a Story Star, and a bonus treasure item.

### S2-4 NPC + dialogue system ✅
1. NPCs are data in `content/world.ts`: greeting, question, 4 picture options (the prototype's quiz art and answers), thank-you line, and a line for talking to them again.
2. Lines are shown one at a time, spoken aloud, with a 🔊 replay button and a big ▶ button.
3. The iOS audio unlock happens on the first tap (the Play button).

### S2-5 Page the owl + Story Compass ✅
1. Page follows you around, introduces the quest, explains *why* the choices matter ("every choice helps my Story Compass learn what stories YOU love"), welcomes you to each zone, and reacts when the compass changes.
2. The compass in the HUD points to your top genre. Tap it and Page explains your top 3.
3. The intro covers character pick, grade ("which grade are you in?"), and the 5-star quest.

### S2-6 Event logger + save ✅
1. Events use the plan.md §3.4 schema (`packages/recs/src/signals.ts`): zone enter/exit with **active time** (idle > 30 s isn't counted), NPC talk/listen, dialogue choice (with the options shown), item pickup, character pick, quest accept.
2. `eventsToProfile()` applies the plan.md §3.5 weights, dwell cap, first-3-visits rule, session decay, and exposure normalization. Its output is valid input for `POST /recommend`.
3. The save lives in IndexedDB (falling back to localStorage, then memory). It never leaves the device in guest mode.

**Tests:** 52 pass, including 5 for signals and 5 for the map (deterministic, everything reachable, items in the right zones, fair distances, NPC options match quiz weights). Played end to end in a browser at desktop and phone size: intro → 5 NPCs → 10 items → library door, with zero errors. The build is about 360 KB gzipped.

## Sprint 3: Quick quest trail + treasure chest ✅

### Design change (2026-11-14, from team feedback)
The Sprint 2 open world took too long to reach books. Kids should get books in **2–3 minutes**, see their recommendation **coming closer with every interaction**, and the game should use **the prototype's questions, made visual and game-like**, not a 10-level game. So:

- **The free-roam map is replaced by a short quest trail.** The hero walks itself from stop to stop (Library → Dragon Mountain → Mystery Swamp → Space Dock → Funny Town → Sports Arena → treasure chest). At each stop a character asks one of the prototype's 8 questions with its picture cards. Kids only tap pictures.
- **A big treasure meter** at the top (like the prototype's progress bar) fills one segment per answer with **+10 points**, and the chest icon at the end wiggles. It always shows how close the books are.
- **Measured:** about **50 seconds** from Play to books for a kid who looks at each question for 3 s, and **32 s** for a returning player (hero and grade are remembered, so 6 questions).
- Kept from Sprint 2: pixel art, characters, zone looks, Page, sound, local save, and the event log. Dropped: free walking, zone dwell time, the Story Compass (the meter does its job better).

### S3-1 Quest trail ✅
`content/trail.ts` (questions, characters, scenery), `world/trail.ts` (map strip), `scenes/TrailScene.ts` (auto-walk, place banners, chest). The camera shows the trail strip under the HUD, with the question below. It works at phone and desktop sizes.

### S3-2 Treasure chest loot (engine v2) ✅
`packages/recs/src/loot.ts`, `openChest()`:
- 🏆 **Golden Book:** the best match to the kid's **answers** (favorite-author boosts are ignored here).
- 🤝 **Friend's Pick:** a favorite author, a read-alike, or an author they rated 👍. Otherwise a strong pick in a different genre.
- 🥚 **Mystery Egg:** a genre the kid hasn't shown interest in, rotating across chests ("A new kind of story to try: Mystery!").
- No book from the last 3 chests comes back, no author appears twice in a chest, and genres shown a lot lately count less.
- **🔄 Swap** (once per book) and **🎒 Save**. Tapping a cover reads the title, author, and reason aloud.

### S3-3 Ratings → hats ✅
In the 🎒 backpack, saved books get 👍 / 👎 / 🤷 (didn't read). **Any** rating earns the next hat (Crown → Wizard Hat → Space Helmet), so kids answer honestly. The hero wears the hat on the trail. Ratings feed the next chest (👍 boosts that genre and author, 👎 lowers them), and rated or saved books are never recommended again.

### S3-4 Welcome back ✅
A returning player keeps their hero and grade. If the backpack has unrated books, Page asks "Did you read any of your treasure books?" and opens the backpack first.

### S3-5 "Books I love" shelf ✅
The backpack shows popular covers for the kid's grade. Tapping ❤️ on books they already read and loved counts like a 👍 (it boosts that author and genre) and keeps those books out of the chest.

### S3-6 Guest mode, fully in the browser ✅
The approved catalog is bundled into the game (about 3.5 KB gzipped), and the engine runs in the browser. **No server is needed to play.** Covers load through our API's cover proxy, so kids' browsers never contact Open Library. If covers can't load, the prototype-style pixel cover shows instead.

### S3-7 The Great Library + Play again any time ✅ *(team request)*
1. The treasure screen has a **✕** at the top right. Closing it makes Page say "Check out the books in your library!" and shows **📚 Go to the library** and **Play again** buttons.
2. **📚 The Great Library** looks like a library: wooden shelves of covers. "⭐ Picked for you" comes first, then one shelf per story type, the kid's favorites first. It shows books for their grade. Tap a cover to hear about it; tap ⭐ to mark "I want to read this".
3. ⭐ books go into the 🎒 backpack (one list of "my books") and **steer the next quest**: their genre and tags count, capped so the answers still matter. They're never recommended back. A 📚 button in the HUD appears after the first chest.
4. **🔄 Play again in the HUD, any time.** Mid-quest, Page asks "Start a new quest?" (Yes/No) so a stray tap doesn't lose progress. After the chest, it restarts right away. A restart cancels the old quest safely.
5. "Welcome back / did you read…?" now happens once per visit, not on every restart.

**Tests:** 63 pass (adds library shelves + ⭐ interest tests). Earlier: 61 pass. New ones cover the loot slots, rotation, swap, reasons, the 8 trail questions, the walking-time budget, a valid request from a finished quest, and saved/rated/loved books never coming back. Played twice end to end in a browser at phone size with zero errors.

## Sprint 4: Classroom accounts + pilot (2 weeks) ⬜ (on hold: not started yet, per the team)
1. **Adult auth (Supabase Auth)** + grown-ups dashboard: create class, printable login cards, delete/export.
2. **Kid login:** class code + avatar + picture password → HMAC session token.
3. **Server-side progress and events:** plan.md §5–6 tables and endpoints, RLS, rate limits.
4. **Retention job + keep-alive ping** (GitHub Actions).
5. **Privacy policy, teacher terms, written security program.**
6. **Kid playtests and device testing,** then launch to 1–2 pilot classrooms.
