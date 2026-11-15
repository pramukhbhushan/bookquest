# Book Recommendations Spec

This file describes how Book Quest finds books and recommends them. It is a spec, not a build plan: the plan file decides the order of work, and this file decides how this feature should behave. If the two disagree, ask before choosing.

## Goal

Replace the hard-coded book list in the prototype with real book data from free APIs, while keeping the recommendations our own. The APIs supply book information (titles, authors, covers, descriptions, subjects). Our code decides what to recommend to each kid.

Keep the existing pixel-art design, game flow, points (+10 per question), and progress bar as they are. Only change how books are found and recommended.

## Users

- Elementary-school kids, grades K–5. Big tap targets, pictures over text, minimal reading.
- Parents and teachers may use search tools; kids never type.

## Book APIs

1. **Open Library (primary, free, no key)**
   - Search API: search by title, author, or subject.
   - Covers API: cover images by cover ID or ISBN.
   - Author lookups: find more books by an author a kid already likes.
   - Send a `User-Agent` header with our app name and a contact email, as Open Library requests.
2. **Google Books (fallback, free API key)**
   - Use only to fill gaps, such as a missing cover or description.
   - Free quota is about 1,000 requests/day, so call it sparingly.
   - Skip any book whose `maturityRating` is not `NOT_MATURE`.
3. **NYT Books API (optional, free key)**
   - Pull current children's best-seller lists (picture books, middle grade, series) so the book pool stays fresh.

## Recommendation rules

- **Curated catalog first.** We keep our own catalog of kid-approved books. Each book is tagged by our team with:
  - grade band: K–1, 2–3, or 4–5
  - one main genre: funny, adventure, fantasy, science & space, mystery, spooky, heartwarming, sports, real life
  - extra tags: dragons, animals, ocean, food, school, etc.
  - Start from the books already in the prototype. Use the APIs to add each book's cover, description, and Open Library ID.
- **Score from the kid's answers.** Each answer adds weights to genres and tags. Only recommend books in the kid's grade band, or one band away with a small penalty.
- **Favorite authors (from user testing).** If the kid picks an author they like, boost other books by that author and "read-alike" books we've linked to that author. Skip that author's most famous book, since they've probably read it.
- **Variety.** Don't return three books of the same genre. Re-rank so results mix genres. "See more books" shows the next set.
- **Explain each pick in kid language**, e.g. "Because you picked the dragon's cliff" or "Because you liked Dav Pilkey."
- **Discovery picks.** If the catalog runs out of good matches, search Open Library live by the kid's top genre. Keep only results whose subjects include "juvenile fiction" or "children," and label them "New discovery."
- **Ratings loop.** Kids can come back and tap 👍 or 👎 on a book they read. A thumbs-up boosts that book's genre, tags, and author; a thumbs-down lowers them.

## Architecture

The game runs in the browser. Browser pages often can't call outside APIs directly, and API keys must never be in the browser. So:

- A small backend (Node.js, as few dependencies as possible) calls the book APIs, caches results, and runs the recommendation logic.
- Endpoints (adjust if there's a better design):

| Method | Path | Purpose |
|---|---|---|
| POST | `/api/recommend` | Takes grade, the kid's answers (or genre/tag weights), favorite authors, books already read, and ratings. Returns ranked books with cover URL, reason, and genre. |
| GET | `/api/authors?name=` | Kid-friendly books by an author. |
| GET | `/api/books/search?q=` | Kid-filtered search for parents/teachers, not kids. |
| GET | `/api/catalog` | Our curated list with tags. |
| GET | `/api/health` | Health check. |

- Cache every API response (in memory plus a file or a free database) to stay well under rate limits.
- If an API is down, still return recommendations from the curated catalog.
- Rate-limit our own calls to Open Library (about 1 request per second) and retry on 429/5xx errors.
- The game's front end calls `/api/recommend` at the end of the quest, shows a pixel-style loading screen while waiting, and falls back to the built-in list if the backend can't be reached.

## Constraints

- **COPPA:** users are under 13. Don't collect names, emails, or any personal info from kids. The backend is stateless or stores only anonymous game data. Saved progress stays in the kid's own browser.
- No ads, no outside links kids can click without a grown-up, no free text input from kids.
- Free hosting at our scale (a few hundred users). Recommend where to host the backend and how to store API keys safely.

## Done when

1. The game and backend code are organized as a small project with a README.
2. A student team can follow the setup steps: getting the free API keys, running locally, and deploying.
3. There's a short explanation of the recommendation scoring so we can tweak the weights ourselves.
4. Automated tests cover the recommendation logic: grade filter, favorite-author boost, variety, ratings.
5. Anything assumed or undecided is listed for the team to review.
