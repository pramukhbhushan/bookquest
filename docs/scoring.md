# How recommendations are scored

All the code is in `packages/recs/src/engine.ts`. All the numbers are in `DEFAULT_WEIGHTS` at the top of that file. Change a number, run `npm test`, and try the quiz.

The defaults reproduce the v0 prototype's ranking, so kids see the same kinds of picks as before. The new parts are ratings, paging, and live discoveries.

## Step by step

1. **Build the kid's profile.** Every answer adds points to genres and tags. For example, "A dragon’s cliff" adds `dragons +3, fantasy +2, adventure +1`. The answer table is `packages/recs/src/answers.ts`, copied from the prototype's `QUESTIONS`. Genres and tags share one list of keys.
2. **Ratings change the profile.** Each 👍 adds `ratingTag` (2) to the rated book's genre and each of its tags, and `ratingAuthor` (5) to every other book by the same author. Each 👎 subtracts the same amounts. Rated books and books already read are never shown again.
3. **Grade filter.**
   | Book's band vs the kid's | Effect |
   |---|---|
   | Same band | `inBand` +6 |
   | One band away | `adjacentBand` −1 (allowed, ranked lower) |
   | Two bands away | never shown |
4. **Score each book** = sum of the profile points for the book's genre and tags, + grade term, + author terms:
   - `favoriteAuthor` +7 if the kid picked this author. **Exception:** if the book is the author's famous one (`famousFor: true`), it's skipped, because they've probably read it.
   - `readAlike` +6 if we linked this book to an author the kid picked (`readAlikeAuthors`).
5. **Variety re-rank.** We pick books one at a time. Each time a genre is picked, later books in that genre lose `variety` (4) points. Also, a page of 3 can hold at most 2 books of one genre while other genres are left. Because of this, "See more books" keeps showing new kinds of books.
6. **Paging.** `page: 0` is the first 3, `page: 1` the next 3, and so on. Pages never repeat a book. `hasMore` turns false at the end. (The prototype loops back to page 0.)
7. **Reason, in kid language.** Picked in this order:
   1. "More from Dav Pilkey, an author you already like"
   2. "Because you liked Dav Pilkey" (read-alike)
   3. "Because you liked *Dog Man*" (the 👍 book or answer that overlaps this book the most)
   4. Because you picked “A dragon’s cliff”
   5. "A favorite for readers your age" (no signal)
   6. "New discovery!" (live Open Library pick)
8. **Discovery.** If a page is short, or its best match is below `weakMatch` (1), the backend *may* add one live Open Library book for the kid's top genre. This only happens when `LIVE_DISCOVERY=true`. Otherwise the candidate is only queued for a teammate to review. See `docs/open-questions.md`.

## Tuning tips

| You see… | Try… |
|---|---|
| Too many books outside the kid's grade | Lower `adjacentBand` (e.g. −3) |
| Favorite-author books crowd out everything | Lower `favoriteAuthor` / `readAlike` |
| Pages feel samey | Raise `variety` |
| Pages feel random / off-topic | Lower `variety` |
| One 👎 kills a whole genre | Lower `ratingTag` |
| Answers barely matter | Raise the numbers in `answers.ts` |

The tests in `packages/recs/test/engine.test.ts` describe behavior (grade filter, author boost, variety, ratings), not exact scores, so most tuning won't break them. If one fails, check whether the behavior it protects is still what we want.
