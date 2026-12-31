# Progress

**Current phase:** 2 is done, with three of the six tour steps (decision 0006). Google sign-in waits for a client ID. **Next:** Phase 3, Ask.

## Results (2026-12-31, on the development PC)

| Gate | Result |
| --- | --- |
| 0: results written, with fallbacks | Passed. Web Push and embeddings work locally. The widget compiles but could not run here (decision 0002) |
| 1: offline note reaches a second browser | Passed, Playwright in Edge against the production build |
| 1: A and B are isolated in every table | Passed, 306 pgTAP checks. Two holes made on purpose were caught |
| 1: link fetcher refuses blocked addresses and redirects | Passed, 74 checks |
| 2: solver tests | Passed, 58 tests in `packages/marbles` |
| 2: 60 marbles at 60 fps on a laptop | Passed: 60.0 fps, p95 17.0 ms, worst of 720 frames 18.9 ms, about 4 ms of main-thread work a frame |
| 2: tour by keyboard alone | Passed, for the three steps that exist |
| 2: no serious axe issues | Passed, no axe issues on any page, both themes |

**New look (decision 0007), measured again:** 60 fps with the new glass, p95 17.0 ms, worst frame 23.6 ms. With the CPU slowed 4x: 30.9 fps, on a busier PC than before. One earlier run failed the "marbles keep moving" check while other programs were busy; the next run passed. Browsers without a graphics card now get the 2D painter.

**How the frame rate was measured:** visible Edge window, 1280 x 800, Intel Arc integrated graphics, Core Ultra 9 185H, 60 Hz screen, pointer events sent every frame for 12 s. **With the CPU slowed 4x it fell to 44.5 fps** (p95 46 ms), so slow phones may drop frames.

The marbles code is under the 60 KB limit (21.8 KB compressed when first measured; a test checks the limit).

Also passing: 191 unit tests, 306 database checks, and 26 browser tests run three times each. Those include four widths, 200% text, reduced motion, no WebGL, and that the demo sends nothing out.

**One failure on the way:** in the first triple run, "deleting for good" failed once in three. Cause: the test took a note leaving the tray (moved to the bin) for a deleted note. Forcing that order reproduced the failure. The test now checks the bin state first, then the deletion.

## Not verified
- CI has never run; there is no GitHub repository yet.
- Browser tests ran only in Edge. Firefox and WebKit are due in Phase 8.
- Google sign-in, and anything on a hosted Supabase project.
- Installing the web app, touch, and tilting the marbles on a real phone.
- A real screen reader. Only axe and keyboard tests ran.
- Transparency and always-on-bottom of the widget on Windows 11.

## Known limits
- After permanent deletion, the browser removes files from Storage. If it closes at that moment, the file stays. Phase 4 adds the server queue.
- The bin does not empty itself after 7 days until Phase 4.
- Real notes are clear glass marbles until topics arrive in Phase 3. Only the demo shows topic colours, glow and clouding.
- Ask matches words, not meaning, until Phase 3.
- Another open browser learns about a change within about 20 seconds, or when its tab is opened again.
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
