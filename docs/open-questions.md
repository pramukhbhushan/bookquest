# Assumptions & open questions (for team review)

Things I assumed or left undecided while building Sprint 1. Each has a recommendation. Tick one off once the team decides.

## Kid safety: which books are OK for kids?
- [ ] **Who reviews books?** Kids only ever see books with `review: "approved"`. The 58 prototype books are marked approved because the team picked them. The 16 starter books added to fill genre gaps are `pending`, so **a teammate must check their grade band, genre, and tags, then set them to `approved`** in `data/catalog.seed.json`.
  *Recommendation:* two teammates review each book. Ask a school librarian to spot-check.
- [ ] **Where do new books come from?** Grow the catalog from public "good for kids" lists instead of raw API search: Caldecott, Geisel, Newbery winners and honors; ALA Notable Children's Books; state children's-choice lists (e.g. Maryland Black-Eyed Susan); NYT children's best-seller lists (optional API).
- [ ] **Live "New discovery" picks: show them to kids or not?** The spec asks for them. Open Library subjects are messy, so I made discovery **off by default** (`LIVE_DISCOVERY=false`). When it's off, candidates that pass the filters go into the `discovery_queue` table for a human to approve. When it's on, a live book must have a "juvenile fiction"/"children" subject, hit no adult-subject words, and, if a Google key is set, be `NOT_MATURE` on Google Books.
  *Recommendation:* keep it off for real kids. Turn it on only for demos, or after the filters have been watched for a while.
- [ ] **Scary/sad content.** The genre `spooky` exists, but there's no "scary level" yet. Do we want a 0–3 scary level and content flags (see plan.md §5 `book_tags`) before the pilot?
- [ ] **"Famous book" flags:** the prototype marks *We Are in a Book!* (not *Don't Let the Pigeon…*) as Mo Willems's flagship. Was that on purpose? The same check applies to the other authors.

- [ ] **Book descriptions from Open Library are community-written.** Some are reader reviews, not summaries (e.g. *Wings of Fire*). They are stored but **not shown to kids**. *Recommendation:* write our own 1–2 sentence kid blurbs during review, as plan.md §7.3 suggests.
- [ ] **Wrong-edition cover:** *Wings of Fire* shows the audiobook CD cover. Set a better `coverId` in the seed during review.
- [ ] **Two books have no cover** (*Magic Tree House: Pirates Past Noon*, *Zoey and Sassafras*). They show the pixel-art cover instead. A Google Books key would likely fill both.

## COPPA / privacy
- [ ] **Google Fonts.** ✅ Fixed in the game (fonts are bundled). The old prototype still loads Lexend and Pixelify Sans from fonts.googleapis.com, which sends a kid's IP to Google. *Recommendation:* self-host the two font files (both are open license).
- [ ] **Rate limiting** keeps IPs in memory for up to a minute per function instance, and never logs or stores them. This counts as "internal operations." Mention it in the privacy policy.
- [ ] **Covers** are proxied through our `api/cover` route, so kids' browsers never call Open Library or Google directly.
- [ ] **Team contact email** for the Open Library `User-Agent` (`OPEN_LIBRARY_CONTACT`). Use a team address, not a personal one.

## Product / tech
- [ ] **Book ID format:** curated books use title slugs (`dog-man`), and live discoveries use `ol:OL123W`. Renaming a title changes its ID, which breaks saved ratings. *Recommendation:* never rename IDs after launch.
- [ ] **Grade band for live books** is unknown, so we assume the kid's band. That's one more reason to keep discovery behind review.
- [ ] **Edge Function bundling:** the function imports the engine from `packages/recs` and the catalog from `data/` (outside `supabase/functions`). If `supabase functions deploy` won't bundle those paths, add a step that copies them into `supabase/functions/_shared/` before deploying.
- [ ] **Supabase free tier pauses after ~1 week idle.** Add a daily keep-alive ping (GitHub Actions) before any pilot.
- [ ] **Front-end ratings and favorite-author grid (S1-9 steps 5–6)** need a small UI design: where the "Read one of these?" screen lives in the quiz flow.

## Game (Sprint 2)
- [ ] **Record Page's and the NPCs' voice lines.** Right now the game uses the device's built-in voice (on-device only), which sounds robotic and is missing on some Chromebooks. *Recommendation:* record the ~40 lines as short MP3s and list them in `systems/audio.ts → RECORDED`.
- [ ] **Phone zoom:** on phones the camera is 2× (about 12 tiles across), so characters look small. Test with real kids on a real phone. Bigger zoom shows less of the map.
- [ ] **Should Page react out loud every time the compass changes?** It's helpful early on, but may get chatty. Watch it in playtests.
- [ ] **Grade question wording:** the intro asks "Which grade are you in?" using the prototype's 3 grade pictures. Is that clear for K–1 kids, or should a grown-up set it?

