# Book Quest RPG: System Architecture & Plan

> **Goal:** Turn the "Book Quest" pixel-art quiz into a playable pixel-art RPG for kids in grades K–5. The game learns reading taste from how a kid plays and gives book recommendations as in-game loot.
> **Constraints:** COPPA, no ads, no kid-to-kid chat, no shared free text, runs in a browser on Chromebooks, iPads, and phones, and costs $0–$20/month for a few hundred users.

---

## 0. TL;DR (the decisions)

| Area | Decision |
|---|---|
| Game engine | **Phaser 3 + TypeScript + Vite**, maps built in **Tiled** |
| Hosting (game + dashboard) | **Cloudflare Pages** (free, unlimited bandwidth, commercial use allowed) |
| Backend / DB / adult auth | **Supabase** free tier: Postgres, Auth (adults only), Edge Functions, Storage |
| Recommendation engine | **One shared TypeScript module** that runs in the browser for guests and in an Edge Function for accounts. It is rule/weight based in v1. |
| Book data | **Open Library = primary** (catalog, authors, subjects, covers, bulk dumps). **Google Books = fallback/enrichment** (descriptions, categories, page counts, backup covers). **Our own curated tags on top** of both. |
| Runtime book lookups | **None on the kid path.** Kids only ever see our cached catalog, and covers are mirrored to our storage. |
| Guest mode | **Fully client-side.** Progress lives in IndexedDB, recs are computed in the browser, and the server stores nothing about the guest. |
| Saved accounts | **Teacher classroom accounts first** (school-authorized consent), **parent accounts second** (email-plus consent). Kids log in with class code + picture password and never type a name. |
| Monthly cost at MVP | **~$1/month** (just the domain). Supabase and Cloudflare stay at $0. |

---

## 1. Architecture Diagram

```mermaid
flowchart TB
    subgraph Devices["Kid devices: Chromebook / iPad / phone browser"]
        GC["Game Client<br/>Phaser 3 + TS<br/>(Tiled maps, audio, tap-to-move)"]
        RE_C["Rec Engine (shared TS module)<br/>runs locally in guest mode"]
        LS["IndexedDB / localStorage<br/>guest save + interest profile"]
        CAT["Catalog snapshot JSON<br/>(~400 books, tags, cover URLs)"]
        GC --> RE_C
        GC <--> LS
        RE_C --> CAT
    end

    subgraph Adults["Parent / Teacher browser"]
        DASH["Grown-ups Dashboard<br/>(same Vite app, /grownups route)"]
    end

    subgraph CF["Cloudflare Pages (static hosting + CDN)"]
        STATIC["Game bundle, sprites, audio,<br/>catalog snapshot JSON"]
    end

    subgraph SB["Supabase (free tier)"]
        AUTH["Supabase Auth<br/>(adults only: magic link / Google)"]
        EF["Edge Functions (Deno/TS)<br/>/kid-login /events /recommendations<br/>/ratings /progress /classes ..."]
        RE_S["Rec Engine (same TS module)"]
        DB[("Postgres<br/>players, events, profiles,<br/>books, tags, ratings, consent")]
        ST["Storage<br/>mirrored cover images"]
        EF --> RE_S
        EF <--> DB
        RE_S --> DB
    end

    subgraph Jobs["Offline / scheduled jobs (GitHub Actions cron, free)"]
        IMP["Catalog importer<br/>(ISBN list → metadata → tags → covers)"]
        SNAP["Snapshot builder<br/>(DB → catalog.json → Pages deploy)"]
        RET["Retention job<br/>(roll up + delete old events, inactive accounts)"]
        PING["Keep-alive ping<br/>(prevents free-tier pause)"]
    end

    subgraph Ext["External book APIs (never called from kid devices)"]
        OL["Open Library API<br/>+ Covers API + bulk dumps"]
        GB["Google Books API"]
        NYT["NYT Books API (optional,<br/>kids' bestseller popularity)"]
    end

    GC -- "loads assets" --> STATIC
    GC -- "account mode only:<br/>HTTPS + kid session token" --> EF
    DASH -- "adult JWT" --> AUTH
    DASH -- "adult JWT (RLS)" --> EF
    GC -- "cover images" --> ST

    IMP --> OL
    IMP -. "fallback / enrich" .-> GB
    IMP -. optional .-> NYT
    IMP --> DB
    IMP --> ST
    SNAP --> DB
    SNAP --> STATIC
    RET --> DB
    PING --> EF
```

**Key properties of this design**

1. **Kid devices only talk to two domains we control:** the game domain and our Supabase project. They never contact Google or Open Library, so no third party gets a child's IP address. This also makes school web-filter whitelisting easy: we hand IT one or two domains.
2. **Guest mode works with zero backend.** The same rec engine runs in the browser against a catalog snapshot. If Supabase goes down or pauses, guests can still play the whole game.
3. **Book APIs sit entirely offline in import jobs.** An API outage never affects a kid's session.

---

## 2. Tech Stack Recommendation

### Game client

| Option | Verdict |
|---|---|
| **Phaser 3 (recommended)** | Mature 2D engine with built-in **Tiled tilemap** support, arcade physics, a scale manager (`Scale.FIT` + `pixelArt: true` for crisp integer-scaled pixels), WebAudio with iOS unlock handling, touch input, and a huge tutorial/example base. Runs well on low-end Chromebooks and iPad Safari. It is free and MIT licensed. Students can find answers to nearly any problem on Stack Overflow or in Phaser examples. |
| Kaplay (ex-Kaboom) | Very easy to learn but less mature for tilemaps, scaling, and larger projects. Fine for game jams, riskier for a product. |
| Excalibur.js | Nice TypeScript-first API but a smaller community. Tiled support comes via a plugin. |
| PixiJS | A renderer, not a game engine. You'd rebuild scenes, input, collisions, and audio yourself. |
| Godot (web export) | Great editor, but big WASM downloads (≥ 10–30 MB) and historically finicky audio/threads on iOS Safari. Slow on school networks. |

**Supporting tools (all free):**
- **Tiled** map editor → exports JSON that Phaser loads directly. Each zone is a Tiled map, and zone boundaries plus NPC spawn points are Tiled object layers (designers can edit without code).
- **Aseprite** (paid, ~$20 one-time, or compile free from source) or **LibreSprite/Piskel** (free) for pixel art in the existing style.
- **easystar.js** for A* pathfinding so kids **tap where to go** instead of using a joystick. Tap-to-move is much easier for K–2 hands. Arrow keys/WASD also work on Chromebooks.
- **Howler.js is not needed.** Phaser's sound manager is enough.
- Audio: voice lines recorded by the team (best for warmth) or pre-generated TTS files, saved as small `.mp3`/`.ogg` files. **Never call TTS at runtime.** Pre-generated files are cheaper, work offline, and send no data to third parties.

### Grown-ups dashboard
Use the **same Vite project, with a separate `/grownups` route built in plain TypeScript + a tiny UI lib (Preact or React)**. It has a few screens: sign in, create class, print login cards, view class reading summaries, delete data. Keep it out of the Phaser bundle.

### Backend: Supabase (recommended)
- **Postgres** (500 MB free) handles all relational data, easy to query, with row-level security (RLS) for adult dashboard access.
- **Auth** is for adults only (magic-link email or Google sign-in for teachers who use Google Workspace).
- **Edge Functions** (TypeScript/Deno) host all kid-facing endpoints and the server copy of the rec engine. We write TypeScript everywhere, so the rec engine module is shared between client and server.
- **Storage** (1 GB free) holds mirrored book covers (~400–1,000 covers × ~25 KB ≈ 10–25 MB).
- **Caveat:** free projects **pause after ~7 days of inactivity**. Fix it with a GitHub Actions cron job that pings a health endpoint daily. Upgrading to Pro is $25/mo, which is above budget, so only do it when there's revenue or a grant.

*Why not Firebase?* Firestore's document model makes the recommendation queries (filter by grade band and tags, join ratings) awkward, and Firebase Auth/Analytics defaults lean toward collecting identifiers. *Why not Cloudflare Workers + D1?* It's also excellent and free, but you'd hand-roll adult auth. Supabase gives the team auth, a DB admin UI (which doubles as the curation tool for book tags in the MVP), and storage in one place.

### Hosting
**Cloudflare Pages** for the static game and dashboard: free, global CDN, unlimited bandwidth, and fine for commercial use. Vercel Hobby is also free, but its terms restrict commercial use, which matters if the startup ever charges schools. Use **Cloudflare Web Analytics** (cookieless, no identifiers) for page-level traffic counts if you want them.

### Repo layout (monorepo, npm workspaces)
```
bookquest/
  apps/game/          # Phaser game + /grownups dashboard (Vite)
  packages/recs/      # shared rec engine + tag taxonomy + event weights (pure TS, unit-tested)
  packages/shared/    # event types, API types (zod schemas)
  supabase/functions/ # Edge Functions (import packages/recs)
  supabase/migrations/
  scripts/import/     # catalog importer, snapshot builder
  content/            # zones.json, npcs.json, quests.json, items.json (tag mappings live here)
```

---

## 3. Game-Signal Design

### 3.1 Solving the "why am I picking pictures?" problem in-world

**Story frame:** The Great Library's books have scattered across the Story Lands, and the kid is a **Book Seeker**. Their companion, **Page the owl** (or a book-shaped sprite), carries a **Story Compass**. Every time the kid does something they enjoy, Page says (in audio): *"Ooh, you like dragons! My compass is glowing. I'll remember that when we find your treasure!"* The compass needle visibly swings toward that zone's color.

- Choices are **quest routes, not questions.** "Which door do you open?" is a door the character actually walks through.
- At the end, the chest **explains itself:** *"You explored Dragon Mountain a lot and helped Detective Frog. So the compass found these books for you!"* Kids understand cause and effect, and parents and teachers see transparent reasoning.
- The **tutorial quest** is "Collect one Story Star from each land." This gives every zone **equal exposure** in chapter 1 (good cold-start data, see §4.5) and teaches movement and tapping before any real choice.

### 3.2 Interest taxonomy (the dimensions we score)

Every zone, NPC, quest, item, dialogue option, and book is tagged with the **same vocabulary**. This shared vocabulary is what connects gameplay to books.

| Layer | Tags (v1) |
|---|---|
| **Genres (12)** | `fantasy`, `mystery`, `science_fiction`, `sports`, `humor`, `animals`, `adventure`, `realistic_friendship`, `history`, `nonfiction_science`, `fairy_folk_tales`, `spooky_lite` |
| **Themes (~25, extensible)** | `dragons`, `magic`, `knights`, `detectives`, `space`, `robots`, `dinosaurs`, `ocean`, `pets`, `soccer`, `basketball`, `school`, `family`, `inventions`, `pirates`, `monsters_friendly`, `superheroes`, `nature`, … |
| **Formats** | `picture_book`, `early_reader`, `early_chapter`, `graphic_novel`, `middle_grade`, `nonfiction_photo`, `poetry_rhyme` |
| **Tone** | `silly`, `cozy`, `exciting`, `scary_mild` |

**Zone → tags (content/zones.json):**

| Zone | Tags |
|---|---|
| Dragon Mountain | fantasy 1.0, dragons 1.0, magic 0.6, knights 0.5, adventure 0.5 |
| Mystery Swamp | mystery 1.0, detectives 0.8, spooky_lite 0.5, animals 0.3 |
| Space Dock | science_fiction 1.0, space 1.0, robots 0.7, nonfiction_science 0.4, inventions 0.4 |
| Sports Arena | sports 1.0, soccer/basketball 0.6, realistic_friendship 0.4, exciting 0.5 |
| Funny Town | humor 1.0, silly 1.0, realistic_friendship 0.5, school 0.5, pets 0.4 |
| *(later)* Animal Forest, Time-Travel Castle, Ocean Reef, Fact Lab | animals, history, ocean, nonfiction_science … |

Format signals come from **objects in the world**, not questions. For example, the comic-panel door in Funny Town → `graphic_novel`, the giant picture-book bridge → `picture_book`, and the "chapter key" quest → `early_chapter`.

### 3.3 Tracked events

| Event `type` | When it fires | Key payload |
|---|---|---|
| `character_pick` | Kid chooses or changes character | `character_id` |
| `zone_enter` | Crosses zone boundary | `zone_id`, `visit_no` |
| `zone_exit` | Leaves zone / session ends | `zone_id`, `active_ms` (idle time excluded) |
| `npc_talk` | Taps NPC, dialogue starts | `npc_id` |
| `npc_listen_complete` | Kid listened to the whole line without skipping | `npc_id` |
| `dialogue_choice` | Picks a picture option | `npc_id`, `prompt_id`, `option_id`, `options_shown[]` |
| `quest_accept` / `quest_decline` | Responds to quest offer | `quest_id` |
| `quest_complete` / `quest_abandon` | Finishes / leaves quest for > N minutes | `quest_id`, `duration_ms` |
| `item_pickup` | Collects item | `item_id` |
| `item_equip` / `item_use` | Wears hat / uses item | `item_id` |
| `item_inspect` | Taps an item to hear about it | `item_id` |
| `chest_open` | Chapter ends, recs shown | `chapter`, `rec_set_id`, `book_ids[]`, `slot_types[]` |
| `book_inspect` | Taps a loot book (hears blurb) | `book_id`, `rec_set_id` |
| `book_save` | Puts book in Backpack ("I want to read this") | `book_id` |
| `book_reroll` | Shakes the chest for a different book | `book_id`, `slot` |
| `book_rating` | 👍 / 👎 / "didn't read" on return | `book_id`, `value: up/down/not_read` |
| `favorite_book_pick` | Taps a cover on "My Bookshelf" (books I've read and loved) | `book_id` (→ author affinity) |
| `unlock_granted` | Reward given | `unlock_id`, `reason` |

### 3.4 Event schema

```json
{
  "event_id": "8c1e2b9a-7f1d-4e0f-9a51-2d1c3e4f5a6b",   // client-generated UUID, used for dedupe
  "v": 1,                                              // schema version
  "player_ref": "plr_4XQ2…",                           // null in guest mode (never sent)
  "session_id": "ses_9K…",                             // random per play session
  "chapter": 2,
  "type": "dialogue_choice",
  "ts": "2026-11-14T19:50:12.120Z",
  "zone_id": "mystery_swamp",
  "payload": {
    "npc_id": "detective_frog",
    "prompt_id": "which_door",
    "option_id": "door_footprints",
    "options_shown": ["door_footprints", "door_rocket", "door_soccer"]
  }
}
```

- Events are **batched on the client** (flush every 30 s, at chest open, and on `visibilitychange`) to keep requests low on school Wi-Fi.
- **No free-text fields.** Every value is an ID from our content files, validated server-side with a zod enum.

### 3.5 Event → interest score mapping

Each event adds `weight × tag_strength` to each tag on the referenced content object.

| Event | Weight | Notes |
|---|---|---|
| `character_pick` | +3.0 | Strong prior. Knight → fantasy, Detective → mystery, Astronaut → sci-fi, etc. Kept even if overwritten later. |
| `zone_enter` | +0.5 | **First 3 visits only.** Revisits (coming back after leaving) are a strong voluntary signal. |
| `zone_exit` (dwell) | +0.8 × ln(1 + active_min) | Log scale, **capped at 10 active minutes**, idle > 30 s excluded. Stops "I left the tablet on Dragon Mountain" from dominating. |
| `npc_talk` | +0.7 | |
| `npc_listen_complete` | +0.5 | Bonus for not skipping. |
| `dialogue_choice` | +2.0 to chosen option | Unchosen options get **0**. Kids pick for many reasons, so don't punish. |
| `quest_accept` | +2.0 | |
| `quest_decline` | −0.3 | Small. |
| `quest_complete` | +1.5 | |
| `quest_abandon` | −0.5 | |
| `item_pickup` | +0.8 | |
| `item_equip` / `item_use` | +1.5 | Sustained use = real preference. Re-equips are capped at 1 per session. |
| `item_inspect` | +0.4 | |
| `book_inspect` | +0.8 | Toward the book's tags. |
| `book_save` | +2.5 | Toward the book's tags. Also +1 author affinity. |
| `book_reroll` | −0.5 | Toward that book's tags only. |
| `book_rating: up` | +4.0 tags, **+5 author**, +3 series | Strongest signal. |
| `book_rating: down` | −1.5 tags, −3 author | Kept **mild**. Kids dislike specific books, not whole genres. |
| `book_rating: not_read` | 0 | |
| `favorite_book_pick` | +3.0 tags, **+6 author**, +4 series | Covers the "authors I already like" request. |

**Turning raw points into a profile:**

```
raw[tag]       = Σ weight_e × strength(tag, object_e) × decay(age_e)
decay(age)     = 0.5 ^ (sessions_since_event / 6)     // half-life of ~6 play sessions; tastes change fast at 7
exposure_norm  = raw[tag] / sqrt(1 + exposure[tag])   // corrects for zones that are just closer to spawn
interest[tag]  = softmax-normalize over genres (temperature 1.5) → sums to 1
```

Store `interest` (≈ 45 floats) plus `author_affinity` (map author_id → −10..+10) plus `series_affinity`. This tiny JSON blob is the **entire player profile**. Raw events can then be deleted after rollup (see §8).

---

## 4. Recommendation Engine

### 4.1 Inputs
- `profile.interest` (genre/theme/format/tone weights)
- `profile.author_affinity`, `profile.series_affinity`
- `grade_band` (K–1, 2–3, 4–5), from teacher/parent setup or, for guests, a picture choice: "Which book is your size?" showing a picture book, early chapter book, or thicker chapter book
- `content_prefs` (max `scary` level, set by a grown-up; default: mild)
- `history`: books rated, saved, or shown in the last N chests
- `catalog`: books with our curated tags, popularity stats

### 4.2 Pipeline (v1: rules + weights)

**Step 1 — Hard filters (eligibility)**
- `grade_min ≤ player_grade + 1` and `grade_max ≥ player_grade − 1`
- `scary_level ≤ content_prefs.max_scary`, and `content_flags` contain nothing excluded by a grown-up
- Not already rated, not saved in Backpack, not in the "favorite books" list
- Has a cover and a `curation_status = 'approved'` (only human-reviewed books reach kids)

**Step 2 — Score each candidate**
```
match    = cosine(interest_vector, book_tag_vector)             // 0..1
author   = tanh(author_affinity[book.author_id] / 5)            // -1..1
series   = book is next unread in a liked series ? 1 : 0
level    = in exact grade band ? 1 : 0.6                        // ±1 band allowed but discouraged
pop      = bayes_thumbs_up_rate(book, grade_band)               // (ups + 3×0.7) / (ups + downs + 3)
fresh    = shown in last 3 chests ? -1 : (shown ever ? -0.3 : 0)

score = 0.50·match + 0.15·author + 0.10·series + 0.10·level + 0.10·pop + 0.05·fresh_jitter
        + 0.30·fresh
```
(`fresh_jitter` = small random 0–1, so two equal books don't always tie the same way.)

**Step 3 — Fill three loot slots, each with a different job** (this is how we guarantee breadth):

| Slot | In-game look | Rule |
|---|---|---|
| **1. Golden Book** | Glowing gold chest | Highest `score`. "Your best match." |
| **2. Friend's Pick** | Book carried by a familiar NPC | Best book by a **liked author or next-in-series**. If none exists, take the highest score whose **primary genre differs** from slot 1 (MMR, λ = 0.7). |
| **3. Mystery Egg** | Hatches into a book | **Exploration slot:** choose a genre from the bottom half of the kid's interest list that they **haven't been recommended in the last 3 chests**, then the most popular grade-appropriate book in it that shares at least one *format or tone* tag with what they like. Example: a kid who loves silly graphic novels gets a silly graphic-novel *nonfiction* book about sharks. |

**Step 4 — Diversity guard across chapters**
- No primary genre may appear in more than 2 of the last 6 recommended books unless its interest is > 0.5 (a true superfan).
- No author more than once per chest, and no more than twice in 3 chests.
- The kid may **shake the chest once per slot** (`book_reroll`) to replace a book. This gives agency and a useful negative signal.

**Step 5 — Explain**
Generate an audio-friendly reason from the top contributing signals: `reason_codes: ["zone:dragon_mountain", "npc:detective_frog"]`. Page the owl says the line using pre-recorded clips stitched together ("Because you…" + "explored Dragon Mountain").

### 4.3 Favorite authors (user-testing request)
Kids can't be expected to type author names, so:
- **"My Bookshelf" room in the hub:** a grid of big covers of popular books for their grade band. Kids tap books they've read and liked (`favorite_book_pick`). Covers are recognizable to pre-readers. Paging is by genre tabs with icons.
- Optional **search** for older kids and grown-ups: a type-ahead over **our catalog only**. The query is matched locally and **never stored or sent with an ID**.
- **Grown-ups** can add favorite authors from the dashboard (adult text input, private).
- If a liked author has few books in our catalog, the server **queues that author for import** (Open Library `/authors/{id}/works.json`). New books show up after a curator approves them.

### 4.4 Ratings feedback loop
1. The kid returns, Page asks "Did you read any treasure books?", and their Backpack covers appear with 👍 / 👎 / 🤷 (didn't read) buttons, each with an audio label.
2. **Every rating, including 👎, earns the same reward** (a new hat, pet, or zone key). If only 👍 earned rewards, kids would just tap 👍 and the data would be useless.
3. The profile updates per the weights in §3.5, and `books.stats` (ups/downs per grade band) updates the popularity prior for everyone.
4. Unlock design: 1 rating → cosmetic, 3 ratings → new zone (e.g., Animal Forest), 5 → character upgrade. New zones also widen the taxonomy, which helps breadth.

### 4.5 Cold start (new player)
- **Character pick** gives an immediate prior (+3).
- **Grade band** comes from the grown-up or the "Which book is your size?" picture choice.
- **Tutorial quest** "One Story Star from each land" provides equal exposure to all zones, so chapter 1 data isn't skewed by map layout.
- **Popularity prior:** when the interest vector is weak (top tag < 0.25), use more `pop` (weight 0.30) and pick slot 3 from the top-liked list for that grade band.
- **Chapter 1 is short** (~8–12 minutes) so the first chest arrives before attention runs out. That matches the old quiz's length.

### 4.6 How it grows later
| Version | Upgrade | When |
|---|---|---|
| v1 | Rules + weights above, weights in a JSON config so non-coders can tune them | MVP |
| v1.5 | **Offline weight tuning:** log `rec_set` + outcomes (save / 👍), compare weight sets, simple A/B by class | ~1k ratings |
| v2 | **Item-item collaborative filtering:** "kids who 👍 this also 👍 that," computed nightly in SQL, used as an extra `cf` term | ~5k ratings |
| v2 | **Auto-tagging assist:** run description text through a small embedding model *offline at import time* to suggest tags; a curator still approves | When catalog > 1,000 |
| v3 | **Contextual bandit** (e.g., Thompson sampling) for the Mystery Egg slot to learn which exploration genres succeed | ~10k chests |
| v3 | Teacher "class collections" (boost books the classroom library actually has) | When schools ask |

Keep the engine a **pure function**, `recommend(profile, catalog, history, config) → RecSet`, with unit tests. That makes every upgrade swappable.

---

## 5. Data Model (Postgres)

> Convention: `uuid` primary keys, `created_at timestamptz default now()`. **No table stores a child's real name, email, birthday, photo, voice, or location.**

### Adults & classes
```sql
adults (
  id uuid pk references auth.users,      -- Supabase Auth user
  role text check (role in ('parent','teacher','admin')),
  display_name text,                      -- adult's own name (optional)
  school_name text null,
  created_at timestamptz
)

classes (
  id uuid pk,
  teacher_id uuid fk → adults,
  name text,                              -- "Room 12" (teacher-entered)
  class_code text unique,                 -- e.g. "OWL-482", printed on login cards
  grade_band text,                        -- 'K-1' | '2-3' | '4-5'
  max_scary int default 1,
  school_year_end date,                   -- drives auto-deletion
  created_at timestamptz
)

consents (
  id uuid pk,
  adult_id uuid fk → adults,
  player_id uuid null fk → players,       -- parent consent is per child
  class_id uuid null fk → classes,        -- school authorization is per class
  method text,                            -- 'school_authorization' | 'email_plus'
  policy_version text,
  granted_at timestamptz,
  revoked_at timestamptz null
)
```

### Players (kids)
```sql
players (
  id uuid pk,
  public_ref text unique,                 -- 'plr_4XQ2…' (what the client sees)
  class_id uuid null fk → classes,
  parent_id uuid null fk → adults,
  nickname text,                          -- GENERATED, e.g. "Brave Otter 7"; never typed by a kid
  picture_password_hash text,             -- hash of 3 picture IDs (+ class salt)
  grade_band text,
  content_prefs jsonb,                    -- {max_scary:1, exclude_flags:[...]}
  last_active_at timestamptz,
  created_at timestamptz,
  check (class_id is not null or parent_id is not null)
)

characters (
  id uuid pk,
  player_id uuid fk → players,
  base_character text,                    -- 'knight' | 'detective' | 'astronaut' ...
  cosmetics jsonb,                        -- {"hat":"dragon_helm","pet":"mini_robot"}
  level int default 1
)

game_progress (
  player_id uuid pk fk → players,
  chapter int,
  current_zone text,
  position jsonb,                         -- {x, y}
  quests jsonb,                           -- {"lost_ball":"complete", ...}
  inventory jsonb,
  unlocks text[],
  save_version int,                       -- optimistic concurrency
  updated_at timestamptz
)
```

### Signals & profile
```sql
events (                                  -- append-only, short-lived (see retention)
  event_id uuid pk,                       -- client-generated → idempotent inserts
  player_id uuid fk → players,
  session_id text,
  chapter int,
  type text,
  zone_id text null,
  payload jsonb,
  ts timestamptz,
  received_at timestamptz default now()
)
index on (player_id, ts)

interest_profiles (
  player_id uuid pk fk → players,
  interest jsonb,                         -- {"fantasy":0.31,"mystery":0.22,...}
  exposure jsonb,
  author_affinity jsonb,                  -- {"OL23919A": 6.5, ...}
  series_affinity jsonb,
  sessions_count int,
  updated_at timestamptz
)
```

### Books
```sql
authors (
  id text pk,                             -- Open Library author key, e.g. 'OL23919A'
  name text,
  alt_ids jsonb                           -- {"google": "...", "wikidata": "Q..."}
)

books (
  id uuid pk,
  ol_work_key text unique null,           -- '/works/OL82563W'
  google_volume_id text null,
  isbn13 text[],
  title text,
  author_ids text[],                      -- fk → authors
  series_name text null,
  series_index numeric null,
  description_short text,                 -- curated 1–2 kid-friendly sentences (also recorded as audio later)
  cover_path text,                        -- our Storage path, never a third-party URL
  page_count int null,
  pub_year int null,
  source_subjects text[],                 -- raw OL/Google subjects (for re-tagging)
  source text,                            -- 'open_library' | 'google_books' | 'manual'
  fetched_at timestamptz,
  curation_status text default 'pending'  -- 'pending' | 'approved' | 'rejected'
)

book_tags (                               -- OUR curated layer
  book_id uuid pk fk → books,
  primary_genre text,
  tags jsonb,                             -- {"fantasy":1,"dragons":1,"humor":0.5,"graphic_novel":1}
  format text,
  grade_min int,                          -- 0 = K
  grade_max int,
  scary_level int,                        -- 0 none … 3 (excluded for K–5 by default above 2)
  content_flags text[],                   -- ['sad_pet_death', 'bullying_theme', ...]
  diversity_notes text[],                 -- for catalog balance audits (representation)
  tagged_by text,                         -- curator handle
  reviewed_at timestamptz
)

book_stats (
  book_id uuid fk, grade_band text,
  shown int, saved int, ups int, downs int,
  primary key (book_id, grade_band)
)
```

### Recommendations & ratings
```sql
rec_sets (
  id uuid pk,
  player_id uuid fk → players,
  chapter int,
  engine_version text,                    -- 'rules-v1.2' → lets you compare versions
  items jsonb,                            -- [{book_id, slot:'golden', score, reason_codes:[...]}, ...]
  created_at timestamptz
)

ratings (
  player_id uuid fk → players,
  book_id uuid fk → books,
  value text check (value in ('up','down','not_read')),
  rec_set_id uuid null fk → rec_sets,
  created_at timestamptz,
  primary key (player_id, book_id)        -- one rating per book; re-rating overwrites
)

backpack (player_id, book_id, added_at, pk(player_id, book_id))
favorite_books (player_id, book_id, added_at, pk(player_id, book_id))
favorite_authors (player_id, author_id, added_by text check (added_by in ('kid_pick','adult')))

author_import_queue (author_id text pk, requested_at, status)
deletion_log (id, subject_type, subject_id_hash, requested_by, completed_at)  -- proof of deletion, no PII
```

**Guest mode** uses the same shapes (`game_progress`, `interest_profiles`, `backpack`, `ratings`) as **one JSON object in IndexedDB**. Converting a guest to an account (once a grown-up consents) is a single upload of that object.

---

## 6. Backend API Endpoints

All endpoints are Supabase Edge Functions under `https://<project>.supabase.co/functions/v1/`, shown below as `/api/v1/...`.

- **Kid auth:** `POST /kid-login` returns a short-lived (8 h) **HMAC-signed session token** (`player_id`, `class_id`, `exp`). Kid endpoints require `Authorization: Bearer <kid_token>`. Kids **never** get a Supabase Auth user and never touch PostgREST directly. The functions use the service role internally and scope every query to the token's `player_id`.
- **Adult auth:** Supabase Auth JWT. Dashboard reads use RLS (`teacher_id = auth.uid()`).
- Validation uses **zod** schemas from `packages/shared` for every request. Unknown fields are rejected, so free text can't sneak in.
- **Rate limit:** a simple per-token counter table or in-memory limit (e.g., 60 req/min). This is plenty for a game that batches events.

### Kid-facing

**`POST /api/v1/kid-login`**: Class code + nickname tile + picture password.
```json
// request
{ "class_code": "OWL-482", "player_ref": "plr_4XQ2", "picture_password": ["cat","rocket","apple"] }
// response 200
{ "token": "eyJ…", "expires_at": "2026-11-15T03:50:00Z",
  "player": { "ref": "plr_4XQ2", "nickname": "Brave Otter 7", "grade_band": "2-3" } }
```
(The client first calls `GET /api/v1/classes/OWL-482/roster`, which returns only `[{player_ref, nickname, avatar}]` so the kid can tap their own avatar tile. Lock out after 5 wrong tries per player for 5 minutes and alert the teacher in the dashboard.)

**`GET /api/v1/me/progress`**: Load save.
```json
{ "chapter": 2, "current_zone": "space_dock", "position": {"x": 312, "y": 188},
  "quests": {"lost_ball": "complete"}, "inventory": ["star_mystery","magnifier"],
  "unlocks": ["dragon_helm"], "character": {"base": "detective", "cosmetics": {"hat":"dragon_helm"}},
  "save_version": 14 }
```

**`PUT /api/v1/me/progress`**: Save (autosave on zone change + every 60 s).
```json
// request
{ "save_version": 14, "chapter": 2, "current_zone": "mystery_swamp", "position": {"x":40,"y":96},
  "quests": {...}, "inventory": [...] }
// response 200
{ "save_version": 15 }
// 409 if save_version is stale (e.g., two tabs) → client reloads latest
```

**`POST /api/v1/events`**: Batch upload (max 100 events).
```json
// request
{ "events": [ { "event_id": "8c1e…", "v": 1, "session_id": "ses_9K", "chapter": 2,
                "type": "zone_exit", "ts": "2026-11-14T19:52:00Z", "zone_id": "dragon_mountain",
                "payload": { "active_ms": 184000 } } ] }
// response 200
{ "accepted": 1, "duplicates": 0, "rejected": [] }
```
On insert, the function incrementally updates `interest_profiles`, so recs don't need to replay history.

**`POST /api/v1/recommendations`**: Called when the kid reaches the chest or library.
```json
// request
{ "chapter": 2, "reroll": null }          // or { "reroll": { "rec_set_id": "…", "slot": "mystery" } }
// response 200
{ "rec_set_id": "rs_71b…",
  "engine_version": "rules-v1.0",
  "items": [
    { "slot": "golden",  "book": { "id": "b_12…", "title": "Dragon Masters: Rise of the Earth Dragon",
        "authors": ["Tracey West"], "cover_url": "https://<project>.supabase.co/storage/v1/object/public/covers/b_12.webp",
        "format": "early_chapter", "blurb_audio": "/audio/blurbs/b_12.mp3" },
      "reason_codes": ["zone:dragon_mountain", "item:dragon_helm"] },
    { "slot": "friend",  "book": { ... }, "reason_codes": ["author_liked:OL…"] },
    { "slot": "mystery", "book": { ... }, "reason_codes": ["explore:nonfiction_science"] }
  ] }
```

**`POST /api/v1/backpack`**: `{ "book_id": "b_12…", "rec_set_id": "rs_71b…" }` → `{ "ok": true }`

**`POST /api/v1/ratings`**:
```json
// request
{ "book_id": "b_12…", "value": "up" }
// response 200
{ "ok": true, "rewards": [ { "unlock_id": "pet_baby_dragon", "type": "cosmetic" } ],
  "progress_to_next": { "zone_animal_forest": "2/3" } }
```

**`GET /api/v1/bookshelf?genre=fantasy&page=1`**: Covers for "My Bookshelf" (favorite-books picker), filtered to the player's grade band.
```json
{ "books": [ { "id": "b_33…", "title": "…", "cover_url": "…", "author_ids": ["OL…"] } ], "next_page": 2 }
```

**`POST /api/v1/favorites`**: `{ "book_ids": ["b_33…","b_90…"] }` → updates author/series affinity, may enqueue author import.

### Grown-up-facing (Supabase Auth JWT)

| Method & Path | Purpose |
|---|---|
| `POST /api/v1/classes` | Create class `{name, grade_band, max_scary}` → `{id, class_code}` + records school-authorization consent |
| `POST /api/v1/classes/:id/students` | Bulk-create N students `{count: 24}` → generated nicknames + picture passwords + **printable login cards (PDF/HTML)** |
| `GET /api/v1/classes/:id/summary` | Class reading summary: top genres, books saved/rated, **no per-event logs** |
| `GET /api/v1/players/:ref/report` | One kid's interests, backpack, ratings (for teacher/parent) |
| `PATCH /api/v1/players/:ref` | Change grade band, content prefs, favorite authors |
| `GET /api/v1/players/:ref/export` | Full JSON export of a child's data (parental review right) |
| `DELETE /api/v1/players/:ref` | Hard-delete a child's data (cascades), writes `deletion_log` |
| `DELETE /api/v1/classes/:id` | Delete class + all students |
| `POST /api/v1/parent/children` | Parent creates a home profile → triggers email-plus consent flow |
| `POST /api/v1/consent/confirm` | Consent link landing (token from email) |

### Admin / curation (admin role only)
| Method & Path | Purpose |
|---|---|
| `POST /api/v1/admin/import` | `{isbns:[...]}` or `{author_id}`: run importer for a batch |
| `PATCH /api/v1/admin/books/:id/tags` | Set curated tags / approve. **For MVP, just use the Supabase Table Editor** instead of building this UI. |
| `POST /api/v1/admin/snapshot` | Rebuild `catalog.json` for guest mode and trigger a Pages redeploy (deploy hook) |

### Guest mode
**No endpoints.** The client fetches `/catalog.v{n}.json` (static, CDN-cached, ~150–250 KB gzipped for 400–600 books) and runs `recommend()` locally. Covers load from our Storage bucket.

---

## 7. Book API Integration

### 7.1 Comparison

| | **Open Library** | **Google Books** | Hardcover | NYT Books API | ISBNdb |
|---|---|---|---|---|---|
| Cost / limits | Free, no key. Polite use expected (~1 req/s; up to ~3 req/s if you send an identifying `User-Agent` with a contact). **Bulk data dumps** available, so there's no rate limit for seeding. Covers API: ~100 lookups/5 min per IP by ISBN; unlimited-ish by cover ID. | Free with API key, **~1,000 requests/day default** (raise via quota request). | Free GraphQL with account token; beta, limits can change | Free with key (~500/day) | Paid (~$15+/mo); over budget |
| Kid / age-level data | Weak: subjects like "Juvenile fiction", "Picture books", "Children's stories". No reading level. | Weak: categories like "Juvenile Fiction / Animals / Dragons" (BISAC-like); `maturityRating` is just MATURE/NOT_MATURE | Some genre/mood tags, no reading level | Lists only: *Picture Books*, *Middle Grade*, *Series* bestsellers. Good for popularity. | Some age fields, inconsistent |
| Covers | Yes, often present; quality varies | Yes, usually present and decent; thumbnails are small | Yes | Yes (list images) | Yes |
| Subject/genre tags | **Rich but messy** (hundreds of free-form subjects such as "Dragons -- Fiction") | Few, coarse, cleaner | Community tags, decent | None | Subjects |
| Author data | **Excellent:** `/authors/{id}/works.json`, stable author keys | Author names only, no IDs | Good | Names | Names |
| Reliability | Volunteer-run nonprofit: **occasional slowdowns/outages** | High (Google infra) | Young service | High | High |
| License | Open data (CC0 for most metadata) | Display terms; caching allowed within ToS | ToS | Attribution required | Commercial |

### 7.2 Recommendation
- **Primary: Open Library.** It's free with no daily cap, has bulk dumps for seeding, open licensing (so we can store and re-serve metadata), and stable **author IDs**, which the "favorite authors" feature depends on.
- **Fallback / enrichment: Google Books.** Use it when an Open Library record lacks a description, cover, or page count, or when OL is down during an import. Key by ISBN-13.
- **Optional: NYT Children's lists** as a popularity seed for cold start (bestseller ≈ broadly appealing).
- **Reading level:** **no free API exists** (Lexile and AR/ATOS are proprietary). We **curate our own** `grade_min/grade_max`, `format`, `scary_level`, and `content_flags`.

### 7.3 Filling gaps: our curated layer
1. **Seed list, not search.** Start from a **curated ISBN list of ~300–500 books** compiled from public award/reading lists: ALA Notable Children's Books, Geisel/Caldecott/Newbery winners & honors, state children's choice lists (e.g., Maryland Black-Eyed Susan, Texas Bluebonnet), and school-librarian recommendations. These lists implicitly vouch for age-appropriateness.
2. **Auto-suggest tags** with a keyword map from raw subjects/categories → our taxonomy (e.g., `"Dragons"` → `dragons, fantasy`; `"Detective and mystery stories"` → `mystery, detectives`; `"Graphic novels"` / `"Comic books, strips"` → `graphic_novel`).
3. **Auto-suggest grade range** from signals: page count (< 48 → picture book, K–2), "Readers (Primary)"/"Easy reading" subjects → early reader, award list age, publisher age range text if present.
4. **A human approves** every book (`curation_status = 'approved'`). In the Supabase Table Editor this takes ~1–2 minutes per book. Split the seed list among teammates: 400 books ≈ 10 hours total. **Recruit a school librarian or education-major volunteer to review flags.** That's the best credibility you can buy for $0.
5. **Balance audit:** a SQL view counts approved books per `primary_genre × grade_band × format`. Every cell should have at least ~8 books so the Mystery Egg slot never runs dry.
6. **Kid-friendly blurbs:** write 1–2 sentence blurbs ourselves (publisher descriptions are too long and sometimes spoil). Record audio later.

### 7.4 Caching strategy
| Data | Where | TTL / refresh |
|---|---|---|
| Book metadata | `books` table (source of truth for the app) | Re-fetch monthly in a GitHub Action, **diff-only**; curated fields are never overwritten |
| Covers | Downloaded once, resized to 2 sizes (e.g., 160 px and 320 px wide, WebP), stored in Supabase Storage; served via CDN with `Cache-Control: public, max-age=31536000, immutable` | Permanent; re-fetch only if missing |
| Catalog snapshot for guests | `catalog.v{n}.json` on Cloudflare Pages | Rebuilt when curators approve changes (deploy hook) |
| Recommendations | Not cached; computed per chest (cheap: ~500 books × ~45 dims) | n/a |
| API responses during import | Local file cache in the import job (`.cache/ol/…json`) | Lets you rerun imports without re-hitting APIs |

### 7.5 Rate limits & etiquette
- Import jobs run **sequentially at ≤ 1 req/s for OL** with an identifying `User-Agent: BookQuestImporter/1.0 (team contact email)`. Use a **team** email, not a personal one.
- Google Books: at most ~800 calls/day budget per run, ISBN lookups only, with the API key kept server-side in GitHub Actions secrets.
- Exponential backoff with jitter on 429/5xx (1 s → 2 s → 4 s … max 60 s, 5 tries), then mark the row `import_failed` for the next run.
- Use **bulk dumps** (OL editions/works dumps) for large seeding instead of thousands of API calls.

### 7.6 If the API is down
- **Kids notice nothing.** Gameplay and recommendations only read our DB/snapshot, and covers are on our storage.
- **Import job:** OL fails, so fall back to Google Books for that ISBN. If both fail, keep the old cached record and retry tomorrow.
- **Missing cover:** show a **pixel-art placeholder cover** generated from title + genre color (looks intentional, like a "mystery tome").
- **Author-import requests** wait in `author_import_queue`.

---

## 8. Privacy and Safety (COPPA)

> *This is an engineering plan, not legal advice. Before launch, have the privacy policy and consent flows reviewed by a lawyer. University law-school clinics and entrepreneurship programs often do this for free for student startups.*

### 8.1 Where we stand under COPPA
- The site is **directed to children under 13**, so **COPPA applies to every visitor**. An age gate for kids isn't needed or helpful. We treat everyone in the game as a child.
- The **FTC's amended COPPA Rule** (published 2025, compliance required by **April 22, 2026**) is in force. It requires a **written information security program**, a **written data retention policy published in the privacy notice** (no indefinite retention), and **separate consent for disclosing data to third parties**. We do no third-party disclosure, which keeps us simple.
- "Personal information" includes names, emails, photos, **voice recordings**, geolocation, **persistent identifiers** (cookies, device IDs, IP addresses), and any information combined with them.

### 8.2 The three modes

| Mode | What's collected server-side | Consent needed | How |
|---|---|---|---|
| **Guest play (default)** | **Nothing tied to the child.** The static site and catalog are served via CDN, and covers come from our storage. Server logs (IP, user agent) exist only at the infrastructure level for security/operations. | **None**, under the "support for internal operations" exception (persistent identifiers used only to deliver and secure the service), as long as we don't build profiles server-side, track across sites, or advertise. Disclose this in the privacy notice. | All progress and the interest profile stay in **IndexedDB on the device**. Recs are computed **in the browser**. There are no analytics SDKs, no cookies beyond functional storage, and no third-party fonts/scripts (self-host everything). |
| **Classroom (recommended first saved mode)** | Generated nickname, picture-password hash, grade band, gameplay events, profile, ratings | **School authorization:** FTC guidance lets schools consent on parents' behalf when data is used **only for the educational purpose** and not for any commercial purpose. The teacher accepts the terms on class creation (record in `consents`). | Teacher creates the class, prints login cards, and kids log in with class code → tap their avatar → picture password. **No kid email or real name, ever.** Offer schools a standard **student data privacy agreement** (many districts use a state template), and expect FERPA and state student-privacy law (e.g., SOPIPA-style laws) to come up. |
| **Home (parent account)** | Same as classroom, linked to the parent | **Verifiable parental consent.** Because data is **used internally only and never disclosed**, the **"email plus"** method is permitted: the parent signs up → we email a consent request → the parent clicks to consent → we send a **delayed confirmation email** (e.g., 24 h later) that lets them revoke. | The parent creates the child profile (generated nickname), and the kid logs in on that device via picture password, or the parent signs in and hands over the device. |

**Guest → account upgrade:** a "Save my adventure!" button shows a **grown-up gate** (e.g., "Ask a grown-up: press and hold for 3 seconds, then solve: 7 × 6") → parent or teacher flow → upload the local JSON.

### 8.3 What we **do not** collect (by design)
- Real names, emails, phone numbers, birthdays, photos, home/school address of the child, precise location
- **Microphone/voice**: the game plays audio, never records it
- **Free text** from kids. All inputs are taps on predefined IDs. The optional catalog search runs locally and is never stored.
- Third-party analytics/ads SDKs, social logins for kids, chat, friend lists, leaderboards with names. Any future "class leaderboard" would show **class totals only**.
- External links for kids. "Find this book at your library" links (WorldCat / the local library's catalog / Libby) appear **only behind the grown-up gate** or in the parent/teacher dashboard.

### 8.4 What we store (account mode) and retention

| Data | Retention |
|---|---|
| Raw `events` | **90 days**, then rolled into `interest_profiles` and deleted (nightly job) |
| `interest_profiles`, `ratings`, `backpack`, `game_progress` | While the account is active |
| Classroom accounts | Deleted **30 days after `school_year_end`** unless the teacher renews; teacher gets 2 reminder emails |
| Inactive accounts (no play in 12 months) | Deleted; the parent/teacher is notified 30 days ahead |
| Server/infrastructure logs | Platform defaults (short); we don't export or join them with player data |
| `deletion_log` | Hashed IDs + timestamp only, kept 3 years as proof of deletion |
| Backups | Supabase free tier has limited backups. Document that deleted data ages out of backups within the platform's window. |

### 8.5 Parent / teacher controls
- **View:** a child's interests ("Loves: dragons, mysteries"), backpack, ratings, chapters played
- **Export:** one-click JSON download
- **Delete:** one-click hard delete (child or whole class), effective immediately in the DB
- **Content settings:** max scary level, exclude content flags, grade band override
- **Revoke consent:** stops collection and deletes data
- **Teacher-only:** reset a kid's picture password, print login cards, end-of-year bulk delete

### 8.6 Security basics (also needed for the written security program)
- Least-privilege: the service-role key exists only in Edge Function secrets, never in the client
- RLS on every table; kid tokens are scoped to one `player_id`
- Picture passwords are hashed with a per-class salt and rate-limited; lockout notifies the teacher
- HTTPS everywhere; dependency updates via Dependabot
- **One named person** on the team owns privacy/security, and the team reviews the written program each semester
- Incident plan: who to notify (schools, parents) and how fast

### 8.7 Child-safety UX rules
- No chat, no user-generated content visible to others, no named leaderboards
- No dark patterns: no streak-loss guilt, no loot-box purchases, no timers pressuring play. **Session soft-stop:** after ~25 minutes Page says "Time for a reading break!" (also a nice product message)
- Book catalog is human-approved, with a default `max_scary = 1` for K–1

---

## 9. MVP vs. Later

### 9.1 MVP scope (6 weeks, team of 3–5)

**In the MVP**
- Hub (Great Library entrance) + **5 single-screen zones** (Dragon Mountain, Mystery Swamp, Space Dock, Sports Arena, Funny Town)
- 3 playable characters (reuse the existing pixel art), tap-to-move + keyboard
- **Page the owl** companion + Story Compass, with voiced lines for all prompts
- ~10 NPCs, ~8 picture-choice dialogues, ~5 mini-quests, ~10 items
- Tutorial "One Star from each land" → **Chapter 1 ends at the treasure chest** with 3 loot slots (Golden, Friend's Pick, Mystery Egg)
- **Backpack** + **return flow with 👍/👎/🤷 ratings** + 3 unlockable cosmetics + 1 unlockable zone stub
- **My Bookshelf** favorite-book picker (author affinity)
- **Guest mode (client-side) fully working**: this is the core demo
- **Teacher classroom accounts:** create class, login cards, picture passwords, server saves, delete/export
- Catalog: **300 approved books** with curated tags, mirrored covers, catalog snapshot
- Privacy policy, teacher terms, data retention job, keep-alive ping
- Tested on: a Chromebook (Chrome), an iPad (Safari), an iPhone and an Android phone

**Deferred to later**
- Parent accounts with email-plus consent (v1.1; classroom first is simpler legally and gives you a pilot channel)
- More zones/chapters, character upgrades with stats
- Audio blurbs for every book, full narration
- Collaborative filtering, bandits, auto-tagging
- Library availability (WorldCat/Libby) links for grown-ups
- Spanish localization (a high-value next step for many schools)
- Teacher class collections, class-level reading goals
- PWA offline mode
- Admin curation UI (keep using the Supabase Table Editor until it hurts)

### 9.2 Week-by-week

| Week | Game / client | Backend / data | Content / design |
|---|---|---|---|
| **1** | Vite + Phaser + TS skeleton, scale/pixel settings, hub map in Tiled, tap-to-move with pathfinding, scene structure | Supabase project, migrations for core tables, repo/CI, Cloudflare Pages deploy of "hello world" | Freeze **tag taxonomy**; draft seed ISBN list (500 candidates); world map sketch; script Page's lines |
| **2** | 5 zones, NPC + dialogue system (data-driven from `npcs.json`), picture-choice UI (big ≥ 64 px targets), audio playback/unlock | Importer v1 (OL → Google fallback → covers to Storage) | Tag zones/NPCs/items in content JSON; curators start approving books (100) |
| **3** | Event logger + IndexedDB save; Story Compass UI; quests & items | `packages/recs` engine + **unit tests**; snapshot builder; events endpoint + incremental profile | Record voice lines; 200 books approved |
| **4** | Treasure chest ending, 3 loot slots, reroll, Backpack; return flow + ratings + unlocks; My Bookshelf | Recommendations, ratings, backpack, progress endpoints | 300 books approved; balance audit |
| **5** | Grown-ups dashboard (create class, login cards, class summary, delete/export); kid login screen | kid-login + tokens + rate limit, RLS policies, retention job, keep-alive | Privacy policy, teacher terms, written security program + retention policy |
| **6** | **Playtests with 6–10 kids** (with parent permission), device testing, perf (≤ 5 MB first load), polish, bug bash | Load test small (300 users), backups/export check | Tune weights from playtest observations; launch to 1–2 pilot classrooms |

**Suggested roles:** 1–2 game devs (Phaser), 1 backend/data (Supabase + importer + recs), 1 design/art/audio + curation lead. Everyone curates books for an hour a week.

### 9.3 Cost estimate (few hundred users)

| Item | Cost |
|---|---|
| Cloudflare Pages + Web Analytics | $0 |
| Supabase Free (DB, Auth, Edge Functions, Storage) | $0 |
| GitHub + Actions (public or student pack) | $0 |
| Open Library / Google Books APIs | $0 |
| Domain name | ~$10–15/year (~$1/mo) |
| Email for magic links/consent | Supabase built-in SMTP has very low limits. Use **Resend free tier** (~3,000 emails/mo) |
| **Total** | **~$1/month** (headroom for Aseprite or a TTS one-off within the $20 budget) |

Upgrade trigger: when you need guaranteed uptime with no pausing, daily backups, or >500 MB of DB, Supabase Pro is $25/mo. Plan this for when there's a pilot contract, grant, or sponsorship.

---

## 10. Risks and Open Questions

### Risks (with mitigations)
| Risk | Mitigation |
|---|---|
| **Kids rate books they didn't read**, or tap 👍 for everything | Same reward for any rating; "didn't read" is a first-class option; weight ratings from rec'd books higher; teachers can see rating patterns |
| **Signals measure map layout, not taste** (zone near spawn = more visits) | Equal-exposure tutorial, hub with equidistant portals, `exposure` normalization, dwell cap, idle detection |
| **Curation workload** (tagging hundreds of books) | Award-list seeds, auto-suggested tags, Supabase Table Editor, librarian volunteer, start at 300 |
| **Repetitive or narrow recs** | Three-slot design with an exploration slot, genre/author caps, catalog balance audit |
| **Inappropriate content slips through** | Human approval gate, `scary_level`/`content_flags`, conservative defaults for K–1, grown-up "report a book" button |
| **Pre-readers can't read UI** | Every prompt has audio, icons over words, ≥ 64 px tap targets, no text-only instructions; test with kindergartners specifically |
| **School devices/network** (filters, old Chromebooks, muted audio) | One/two domains to whitelist; small assets (≤ 5 MB first load, lazy-load zones); visual cues when audio is muted; 30 fps target |
| **iPad Safari quirks** (audio unlock, fullscreen, storage eviction) | Unlock audio on first tap; no reliance on fullscreen API; guests warned that clearing Safari data erases progress → nudge to "Save my adventure" with a grown-up |
| **Supabase free-tier pause / limits** | Daily keep-alive; guest mode works without backend; budget for Pro at pilot |
| **COPPA missteps** (a stray analytics script, Google Fonts, third-party cover URLs) | No third-party requests from kid pages (enforce with a strict **Content-Security-Policy**), privacy review checklist on every PR, legal review before launch |
| **Representation gaps** in catalog | `diversity_notes` field and audit; source from diverse award lists (e.g., Coretta Scott King, Pura Belpré, Schneider Family, APALA awards) |

### Open questions for the team
1. **Go-to-market: schools first or families first?** *Recommendation: schools/classrooms first.* Consent is simpler (school authorization), you get concentrated playtesters, and teachers are a channel. Add parent accounts in v1.1.
2. **How do we know a kid read a book?** Honor system for now. Later, a teacher "confirmed read" toggle could weight ratings higher.
3. **Do recommendations point anywhere?** For example, the school library shelf, the public library, or nothing. *Recommendation:* MVP = "Show this to your librarian!" card (printable/QR for teachers); later, library links behind a grown-up gate. **Never** link to stores (it looks like ads, and kids can't buy anyway).
4. **How long is a chapter, and how often does a chest appear?** *Recommendation:* chapter 1 ≈ 10 min; later chapters 10–15 min, one chest each.
5. **How visible should the "taste learning" be?** *Recommendation:* fully visible via the Story Compass and "because you…" lines. It fixes the "why am I picking?" problem and builds trust.
6. **Single combined grade band or finer levels?** *Recommendation:* 3 bands (K–1, 2–3, 4–5) with ±1 tolerance for v1.
7. **Language support:** is Spanish needed for pilot schools? Plan the content JSON with i18n keys from day 1 even if only English ships.
8. **Art pipeline:** are we drawing everything, or mixing in CC0 packs restyled to match? Check every asset's license.
9. **Who owns privacy/security,** and who signs data agreements with schools?
10. **Success metrics:** e.g., % of chests where at least 1 book is saved, % of saved books later rated, % of 👍 among rated, return rate within 2 weeks, and teacher-reported "kids checked out a recommended book." Decide these before the pilot so v1.5 tuning has a target.
11. **Prototype migration:** reuse the existing 8 quiz questions as the first NPC dialogues (proven picture choices) and the existing characters as the starting roster.
