# Progress

**Current phase:** 1 is done, except Google sign-in, which waits for a client ID. **Next:** Phase 2, marbles.

## Results (2026-12-31, on the development PC)

| Gate | Result |
| --- | --- |
| 0: results written, with fallbacks | Passed. Web Push and embeddings work locally. The widget compiles but could not run here (decision 0002) |
| 1: offline note reaches a second browser | Passed, Playwright in Edge against the production build |
| 1: A and B are isolated in every table | Passed, 306 pgTAP checks. Two holes made on purpose were caught |
| 1: link fetcher refuses blocked addresses and redirects | Passed, 74 checks |

Also passing: 121 unit tests, and 13 browser tests run three times each with no failure. Those include axe in both themes, four widths, 200% text and a keyboard-only journey.

## Not verified
- CI has never run; there is no GitHub repository yet.
- Browser tests ran only in Edge. Firefox and WebKit are due in Phase 8.
- Google sign-in, and anything on a hosted Supabase project.
- Installing the web app on a real phone.
- Transparency and always-on-bottom of the widget on Windows 11.

## Known limits
- After permanent deletion, the browser removes files from Storage. If it closes at that moment, the file stays. Phase 4 adds the server queue.
- The bin does not empty itself after 7 days until Phase 4.
- Saved links to private notes are not visited, so they get no title.

## Machine (checked 2026-12-31)
Windows 11, Node 24.15, pnpm, Docker Desktop, WSL2 Ubuntu, WebView2 159. Missing: Rust, MSVC C++ build tools.

## Decisions on conflicts in the brief
1. **Deleted text inside old answers.** Permanent deletion also redacts assistant messages that cited the note.
2. **Note made private later.** The same transaction removes its citations, brief items and topic-share exposure.
3. **Later edit wins, in any order.** Compare edit time, then a fixed tie-breaker. The server limits timestamps that are ahead of its clock.
4. **Push and desktop timer for one occurrence.** One alert per device is expected. Dismissing clears the others at next sync.
5. **Voice notes.** Audio is stored; transcription happens only on the device, because browser speech recognition may upload audio.
6. **Glass colours on buttons.** Contrast is computed; a pair below 4.5:1 is adjusted or gets dark text.

## Open problems
- Smart App Control blocks unsigned programs on this PC, and on the PCs of some future users. The widget trial needs a GitHub runner or another PC (decision 0002).
- Supabase may retire built-in `gte-small` (decision 0004).
