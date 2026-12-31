# 0009: Many people at once, sharing, and what we took from Memoric

**Memoric.** The owner asked for its features and for inspiration from it. Taken: cards by source, search by meaning, topics ready from the start, shareable topics, and a question box on the front page. Not taken: its look (the brief asks for an original design) and its paid plan (rule 1: free only).

## Holding up
- **Limits a minute, for each person**, counted in the database so that every server process shares them: ask 12, web 6, link details 40, capture 60, embeddings 300. Over the limit is a 429 with `Retry-After`. Every API route starts with `guard()`, which also checks the site, size and sign-in.
- **Checking for changes** happens every 20 s in use, up to 2 minutes when nothing happens, and up to 5 minutes while the server fails, with random spread so that browsers do not all return together. Opening the tab checks at once.
- **`pull_notes`** reads at most one page from each index, however many notes there are.
- **Long notes.** Splitting 100,000 characters into passages took 16 s and now takes 0.04 s. Before, one pasted document could hold a database connection that long.
- **`/api/health`** answers 200, or 503 when the database does not.

**Load test** (`pnpm load`: 500 people, 100,000 notes, 8 s a level, everything on one PC, no errors in any run):

| At once | Before | After |
| --- | --- | --- |
| 20 | 1,130 a second, p95 28 ms | 1,029 a second, p95 34 ms |
| 60 | 1,014 a second, p95 148 ms | 1,340 a second, p95 63 ms |
| 150 | 560 a second, p95 493 ms | 523 a second, p95 533 ms |

One run each, so small differences mean nothing. The new query is not clearly faster at this size. What lowers the load is asking less often. The test skips the web server, embeddings and AI, and a small hosted database will be slower than this PC. `[to measure]` on the real host before inviting many people.

## Sharing a topic
- The list of notes is fixed when the link is made. A note sorted into the topic later never becomes public by itself.
- Notes are shown as they are now. Private or binned ones, and ones moved out of the topic, disappear at once. If such a note is made public again or put back, it returns to links that still work.
- Only a hash of the link is stored. Links end after 1, 7 or 30 days, 20 a person at most. The page is plain text and asks search engines to stay away.

## Topics with only a name
A name alone is further from its notes than a topic with examples, so it has its own limit, 0.19 instead of 0.15. The margin is now 0.010 for both. By name alone: 28 right, 3 wrong, of 84. With two examples: 34 right, 8 wrong, 30 without, of 72; 5 of 36 strangers got one. Decision 0008 has the earlier figures. The limits were chosen on these same notes, so expect worse on real ones.

## Search by meaning
It shows notes under distance 0.185, apart from the word matches. That number is a judgement between the two limits in decision 0008, and has only been tried in one browser test.

## The human side
Today brings back one note not touched for 14 days, asks one question and shows the week. There are no streaks, scores or guilt: missing a week costs nothing. A private note is not brought back, because someone may be looking over your shoulder.
