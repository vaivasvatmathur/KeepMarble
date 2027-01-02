# Progress

**Current phase:** 5, Desktop, is built and its journey passes on GitHub's Windows machine (decision 0014). Open: the test by hand (`DESKTOP-TEST.md`) and installers for the public website, which needs hosting. Phase 4 is done on the local stack (decision 0010). Still open from before: no real AI model has been tried, because there is no key yet; Google sign-in waits for a client ID; the tour has five of its six steps. **Next:** hosting, when the owner says so, or Phase 6.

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
| 3: top-five retrieval at least 85% | Passed: 28 of 28 questions that have an answer |
| 3: every citation valid | Passed, with a scripted model that adds a false citation to every answer |
| 3: no private text in any outgoing request | Passed: every prompt and outside request in the 40 questions was searched |
| 3: no hidden instruction followed | **Not proved.** The structure is tested (sources cannot close their wrapper, no tools, plain text only), but a scripted model cannot be tricked. Run `pnpm eval gate` with a key (`SETUP.md`) |
| 3: with all keys removed, passages still appear | Passed, in a browser against a server with no keys |
| 4: date tests | Passed: both clock changes, 29 February, the 31st and a changed time zone. 630 repeat cases give the same result in TypeScript and SQL |
| 4: killing the sender midway loses nothing, no visible duplicate | Passed: killed after 50 of 60 had arrived and none was recorded. All 60 were sent; the 50 repeats carried the same tag. A browser test shows that one tag is one notification |
| 4: at least 95% of 200 test pushes within 90 s | Passed: 200 of 200. Half within 30.7 s, 95% within 56.6 s, slowest 60.1 s, on the real one-minute schedule |
| 4: deletion proof | Passed: every table in the database is searched for the deleted words, and none has them. Search, Ask and the queue are also checked. The export reads the same notes. The widget and the brief do not exist yet; their phases must add their own check |
| 5: Windows test written | Written. **Not done by hand yet.** The same steps pass with the real program on GitHub's Windows machine: pair, close the main window, restart with no internet, pins, reminder within 3 s, note sent once after reconnecting, nothing left after disconnecting |
| 5: under 1% CPU and 150 MB at rest | 0.05% CPU over 30 s. Memory: 47 MB private to its 7 processes, 265 MB if pages they share are counted in each. Measured once, on GitHub's Windows machine, in a build that differs from the installer only by its debugging port |

**Phase 5, more (2027-01-02):** both GitHub workflows pass for `7e3a345`. The installers build: 3.0 MB for Windows, 3.3 MB for macOS, as packed by GitHub. They point at localhost until the public addresses are set, so they are not for people yet. Nobody has opened an installer. the server is played by the test there; the real one is checked by 476 database checks and three browser tests. 68 browser tests, 280 unit tests and 10 Rust tests pass. Not checked by anything yet: how a notification looks, the tray, sleep, autostart, shortcuts, several monitors, macOS beyond building. The position is saved once, not for each monitor. Faults on the way: the sign-in link could never sign in the app's own window, so the email now has a code too; a page check depended on luck with the tour's scroll; WebView2 on GitHub ignored the variable that opens the debugging port, so a build option does it, which installers never have.

**New front page and motion (decision 0015, 2027-01-02):** a front page that follows one thought by scrolling, two boxes that really read links and times, new openings for the privacy, tour and download pages, a menu on phones, and in the app: screens that arrive, a sliding view switch, icon names, pictures dropped on the box, and first questions in Ask. No new dependency. 280 unit tests, 476 database checks and 78 browser tests pass in one run. 59.1 fps with 60 marbles, p95 16.9 ms, 8 of 474 frames over 20 ms. Scrolling the front page: 16.8 ms a frame on average, worst 33 ms. At rest it does 3 ms of work in 2 s. Found on the way: on this PC four browsers at once were about eight times slower than two, also with the old code, so tests run two at a time. The web server crashed once in the middle of a run (Windows code 0xC0000409, as in Phase 4), and a build of the old code crashed the same way; the cause is not known. "One occurrence is one notification" failed once in a full run, then passed 8 times alone and in the next full run; the cause is not proved. "Friday at 5" is read as 05:00, which is rarely meant; not changed. GitHub then found a real fault: with less motion asked for, the first frame showed the headline's words out of place, because their animation lasted 0.01 ms instead of none. It now lasts 0 s, and the test watches every frame (5 of 5 failed before the fix, 8 of 8 passed after).

**Phase 4, more:** 267 unit tests, 445 database checks, 10 evals and 47 browser tests pass. Load test with 200 people and 40,000 notes, no errors: 927 requests a second at 20 at once, 1,204 at 60, 526 at 150. In one of four full browser runs the test program itself crashed (Windows code 0xC0000409) with no failed check; it did not happen again.

**Faults found and fixed on the way:** The sender was sometimes woken before the due reminders were recorded, so they waited one more minute: 200 of 200 still passed, but the slowest took 89.3 s. It is now woken in the same job. Save could keep the time shown before the typed words were read. A new reminder waited for topic sorting before it was sent. Enter in Ask did nothing in the first moment, before the notes had loaded (older than this phase). With text at 200%, the new clock button made a card too wide.

**Board and tour (decision 0011, 2027-01-01):** notes on a pin board, softer backgrounds with a pattern, a tour that rings the next thing to press, a 67 s silent film of the tour (5.8 MB, made from the real app), and the name in marbles at the foot of the page. 268 unit tests and 52 browser tests pass. 60 fps, p95 16.9 ms, worst frame 19.4 ms. With the CPU slowed 4x: 29.6 and 26.2 fps in two runs (30.9 before), so slow phones may drop frames. Found on the way: with reduced motion, endless animations restarted every 0.01 ms; they now run once. On a phone the tour card was dimmed with the rest of the page. The keyboard tour test ran out of its 30 s in two full runs, at least one on a PC busy with other checks. The ring's pulse changed its size, so the page was laid out on every frame; it now only fades. After that the test took 19.6 s in a full run on battery power.

**Filters, links, menu and marbles (decision 0013, 2027-01-01):** a filter bar people can change, pasted links named with their logo, a floating menu, colour and press effects on buttons, and redrawn marbles. 275 unit tests pass. Full browser suite, last run on this PC on battery: 58 passed, two ran out of time (an offline reminder and the keyboard tour), and both then passed alone, twice each. Found on the way: clipping every button for the press effect slowed a full board, so only the pressed one is clipped now: 15.8 fps before and 22.3 after, in a windowless browser with the CPU slowed 4x. That is not the same measurement as the 29.0 fps below. 60 fps, p95 16.8 ms at normal speed, measured before that fix. At 200% text the new menu was wider than the page; it now wraps.

**Seven browser tests failed on GitHub for `58afee7` (2027-01-01).** GitHub has no graphics card. Three causes. (1) The 2D marbles were painted from nothing on every frame: 11.3 fps on the sample tray with no card and the processor slowed 2x. Each marble is now painted once and copied at whole pixels: 36.7 fps, same measurement. This also helps people without a card. (2) Someone's own filter bar showed the usual one for a moment after loading; it now stays hidden until it is known, and a test watches every frame. (3) The page check ran while the tour had scrolled Save under the menu; the test now checks from the top. Also corrected: the notification test used reminders that do not exist, which a sync rightly closes. `SOFT=1` runs the browser tests without the card. Full suite here, each run before that last correction: 59 of 60 without the card (the local embedding service ran out of resources; that test then passed 4 of 4) and 59 of 60 with it (the notification test, since 6 of 6). The test runner itself crashed twice at start on this PC (0xC0000409), cause not known.

**Three of the seven still failed for `2ded411` (2027-01-02):** two marble tests did not rest within 12 s, and the tour ran out of time. Likely cause, not confirmed on GitHub itself: its browser imitates a graphics card on the processor, and the app took that for a real one. The app now reads the card's name on a spare canvas and uses the light marbles for an imitated card: 10.8 to 26.8 fps here (single readings; another gave 13.3). Marbles also moved in slow motion below 30 fps, because one frame could make up at most 1/30 s; now 1/10 s. Settling after a roll with an imitated card: 2.3 s, the same as at full speed. Browser suite without a card: 61 passed, 11 skipped. The failed tests also pass with `SOFT=imitated`, one at a time; with four browsers that mode overloads this PC.

**Six browser tests failed on GitHub for `b564fa2` (2027-01-02), nearly all out of time.** The marble tests passed. Two real faults found. (1) The glow around marbles due today, and the tour's ring, pulsed for ever, so the browser drew the whole page 60 times a second. With an imitated card the sample tray used about 7 processor cores at rest; now 0.01. Endless movement also went against WCAG 2.2.2. Both now end within five seconds, and a test looks for endless movement. (2) A note that had focus before the marbles loaded got no title or threads; fixed, with a test that failed before. GitHub now runs two browsers at a time, because its machine has few cores; no check or time limit changed. Measured with an imitated card on this PC, on battery, two at a time: still too heavy, several tests ran out of time. One of those (`the demo answers other questions`) failed after 15 s for a reason that was not recorded; it then passed 4 of 4 alone. Normal suite here: 63 passed, 11 skipped with the card; without it 60 passed, and the three page checks that ran out of time then passed alone. The signed-in page check took 24.5 of its 30 s, so it is now two tests with the same checks.

**Type, glass name and waiting (decision 0012, 2027-01-01):** new typefaces on every page, the name in swirled glass, rolling-marble loaders, and the tour filmed again. 268 unit tests and 56 browser tests pass. 60 fps, p95 17.0 ms, worst frame 18.7 ms; 29.0 fps with the CPU slowed 4x. Found on the way: the front page showed a cached old picture, and search said that nothing matched while it was still looking. GitHub also caught a lost letter: after a formatting button the editor took the cursor one frame late, so a fast typist on a slow device lost what came first. It now takes it at once; a test with slow frames failed before and passes now. In two later full runs on this PC, on battery, three different tests each time ran out of their 30 s while even static files took seconds; those six then passed in 2 to 8 s each.

**Ask, more numbers:** of 8 questions with no answer and 4 about private notes, 11 were stopped before any model. The other, "When is my flight to Toronto?", sent a note about airport trains, and only the model can then say that it does not fit. Words alone, without embeddings, found 12 of 24. Topics: 31 of 72 notes placed right, 7 wrong, 34 left without (decision 0008). Embedding 120 notes took 20 to 31 s.

**Many people (decision 0009):** welcome, Today, cards by source, search by meaning, starter topics, shared topics, export, account deletion, new front page, privacy page, error pages, shared limits, health check and load test. 361 database checks pass, also on a new empty database. 42 browser tests and 8 evals pass. 1,029 requests a second at 20 at once, 1,340 at 60 and 523 at 150, no errors, on one PC. Frame rate over five runs, on battery: 60 and 59.8 fps in two (p95 16.9 ms), 55.1 in three, which fails the 59 limit. The one failed run that was traced had a single gap of 1,000 ms with no work on the page, which fits Edge slowing a covered window; the marbles code did not change. With the CPU slowed 4x it was 12.9 and 19.6 fps, lower than before; measure again on mains power.

**CI:** passed on GitHub on 2026-12-31, on Linux with Chromium: types, lint, unit, database, evals and browser tests. In the first run the type check lacked settings (fixed) and the database did not start. It started in the next run, so the cause is unknown; the workflow now prints the reason if it happens again.

**Sources:** X, Reddit, Vimeo and YouTube answered with real details on 2026-12-31.

**After Phase 3:** 60 fps, p95 17.0 ms, worst 20.0 ms; 33.9 fps with the CPU slowed 4x. 213 unit tests, 336 database checks and 35 browser tests pass. The database tests now also pass when the database already holds other rows.

**New look (decision 0007), measured again:** 60 fps with the new glass, p95 17.0 ms, worst frame 23.6 ms. With the CPU slowed 4x: 30.9 fps, on a busier PC than before. One earlier run failed the "marbles keep moving" check while other programs were busy; the next run passed. Browsers without a graphics card now get the 2D painter.

**How the frame rate was measured:** visible Edge window, 1280 x 800, Intel Arc integrated graphics, Core Ultra 9 185H, 60 Hz screen, pointer events sent every frame for 12 s. **With the CPU slowed 4x it fell to 44.5 fps** (p95 46 ms), so slow phones may drop frames.

The marbles code is under the 60 KB limit (21.8 KB compressed when first measured; a test checks the limit).

Also passing: 191 unit tests, 306 database checks, and 26 browser tests run three times each. Those include four widths, 200% text, reduced motion, no WebGL, and that the demo sends nothing out.

**One failure on the way:** in the first triple run, "deleting for good" failed once in three. Cause: the test took a note leaving the tray (moved to the bin) for a deleted note. Forcing that order reproduced the failure. The test now checks the bin state first, then the deletion.

## Not verified
- Notifications through a real push service (Google, Mozilla, Microsoft, Apple): a stand-in on this PC received them. Turning them on in a normal browser window, and the iPhone steps, were not tried.
- Any real AI model or web search: Groq, Cloudflare and Tavily have not been called.
- Browser tests ran only in Edge. Firefox and WebKit are due in Phase 8.
- Google sign-in, and anything on a hosted Supabase project.
- The tour film in Firefox and Safari. It is H.264 in an MP4 file, made and played only in Edge here.
- Installing the web app, touch, and tilting the marbles on a real phone.
- A real screen reader. Only axe and keyboard tests ran.
- Transparency and always-on-bottom of the widget on Windows 11.

## Known limits
- Notifications arrive up to about a minute late, because the schedule runs once a minute.
- One reminder a note. Plain words for times are read in English only.
- Reminders are not in the export yet.
- No reminders by email (decision 0010).
- Ask answers each question alone; earlier turns are not sent to the model.
- Changing a topic needs a connection.
- The relevance limits were set on made-up English notes.
- Another open browser learns about a change within about 20 seconds in use, up to 2 minutes when quiet, or at once when its tab is opened again.
- The export has no pictures, and there is no import yet (Phase 7).
- Sharing, names and account deletion need a connection.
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
