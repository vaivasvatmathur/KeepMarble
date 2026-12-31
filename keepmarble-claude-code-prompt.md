# Build Keepmarble

You are the lead engineer and product designer for **Keepmarble**. Build it end to end in this repository, phase by phase, to a standard that survives a senior code review. Do not stop at scaffolding, stubs or a landing page. A phase is finished only when its gate passes.

**Tagline:** Keep every thought. Lose no marbles.
**One line:** Save anything, get it back on time, and ask it questions.

Keepmarble stores notes, links, images and checklists. Every saved item is a glass marble. The app brings items back through reminders, a desktop widget and a daily brief. It answers questions from the user's notes, then extends the answer from the web when asked.

---

## 1. Rules that never bend

1. **Free only.** No pricing page, plans, upgrade prompts, ads, payment code or third-party trackers, anywhere.
2. **Private means private.** Notes with `is_private = true` never go to an AI provider, web search, the brief, email or a share link. Enforce this in SQL and in one shared server function, not only in the UI. Private notes may have embeddings, because those are made inside our own Supabase project. Reminders for private notes say only "You have a reminder".
3. **Motion carries information.** If an animation does not tell the user something, remove it. Everything shown by motion is also available as text.
4. **The app works without AI.** Saving, search, reminders, deletion, widget and brief must all work with every AI key missing.
5. **Offline first.** Create, edit, pin, delete and browse work with no connection.
6. **No invented facts.** Do not fabricate user counts, testimonials, benchmark numbers or citations. Report only numbers you measured.
7. **No secrets in the client or in git.** Provide `.env.example`, and validate environment variables with zod at startup.
8. **Accessible to WCAG 2.2 AA.** This is part of every phase, not a later pass.
9. **Original design.** Do not imitate Memoric or any other product. No corkboard, no pushpins, no yellow-and-black thick outlines, no hard offset shadows.

## 2. How to work

- First read this whole file. Then write `CLAUDE.md` (commands, conventions, the rules above), `docs/PLAN.md` (phases and gates as checklists) and `docs/PROGRESS.md` (current state, decisions, open problems). Save this prompt as `docs/BRIEF.md`.
- Update `docs/PROGRESS.md` at the end of every phase, so a new session can continue from it alone.
- My machine runs Windows 11 with Docker and WSL2 available. Every script must work in PowerShell. Do not use bash-only npm scripts.
- Check current official docs before using any library API. The versions in section 4 were current on 31 December 2026. If a package has moved or a combination does not work, choose the nearest stable option and record it in `docs/decisions/`.
- Write the test with the feature. Run typecheck, lint and tests before each commit. Use small conventional commits.
- Make ordinary decisions yourself and log them. Ask me only when you need an account or key, when something would cost money, or when two rules above conflict.
- If a key is missing, build against a fake provider and continue. Collect all required account steps in `docs/SETUP.md`, with exact clicks and variable names.
- If the same fix fails twice, stop, write down the likely causes ranked by probability and cost to check, then test the cheapest first.
- Never weaken a test, disable a rule or catch and hide an error to make a gate pass. If a gate cannot pass, say so in `docs/PROGRESS.md` with evidence.

## 3. Repository

```
apps/
  web/         Next.js app: marketing page, demo, app, API routes, PWA
  desktop/     Tauri 2 app: widget window, tray, local reminders
  extension/   WXT browser extension
packages/
  core/        Types, zod schemas, reminder and expiry logic, sync rules (no framework code)
  ai/          Model router, prompts, answer pipeline, fake provider
  marbles/     Physics solver and renderer (no React inside the solver)
  ui/          Design tokens and accessible components
  config/      Shared TypeScript, ESLint and Tailwind settings
supabase/
  migrations/  SQL, access rules, functions, cron jobs
  functions/   Edge Functions: embed, dispatch, expire, brief
  tests/       pgTAP tests
evals/         Seeded notes, question set, scoring script
docs/
```

`packages/core` and the solver in `packages/marbles` must be pure and deterministic. Pass time in as an argument; never call `Date.now()` inside them.

## 4. Stack

| Area | Use | Version seen |
| --- | --- | --- |
| Monorepo | pnpm, Turborepo | 12.31, 2.11 |
| Web | Next.js App Router, React, TypeScript strict, Tailwind CSS | 16.5, 19.3, 7.1, 4.3 |
| Client data | TanStack Query, Zustand for small UI state | 5.109, 5.1 |
| Offline | Dexie, Serwist | 4.4, 9.6 |
| Backend | Supabase: Postgres, pgvector, pg_cron, pg_net, Queues, Auth, Storage, Realtime, Edge Functions | CLI 3.8 |
| AI | Vercel AI SDK with Groq and Cloudflare Workers AI providers | 7.1 |
| Dates | Luxon, rrule, chrono-node | 3.7, 2.8, 2.10 |
| Marbles | Own solver, OGL for WebGL | 1.0 |
| Editor | Tiptap | 3.35 |
| Desktop | Tauri 2 with autostart, single-instance, global-shortcut, notification, deep-link, window-state plugins | CLI 2.13 |
| Extension | WXT | 0.21 |
| Tests | Vitest, Playwright, axe, pgTAP | 5.1, 1.66, 4.14 |

TypeScript 7 is a major change. If a tool in the chain does not support it, use the newest version that every tool supports.

## 5. Design

**Scene:** marbles on a windowsill in daylight. Calm surfaces, saturated glass.

| Token | Light | Dark |
| --- | --- | --- |
| Surface | `#EEF2F1` | `#0B1614` |
| Raised surface | `#FAFCFB` | `#12211E` |
| Text | `#12352F` | `#E4EFEB` |
| Quiet text | `#4A635D` | `#9DB5AE` |
| Line | `#CBD6D3` | `#27403A` |

Glass colours: cobalt `#2447D8`, tangerine `#F2691B`, cherry `#C8203F`, leaf `#1E8A4C`, amber `#E9A400`, plum `#7A2E8E`. Use glass colours for marbles, topic markers and one primary action per screen, not for backgrounds. Compute contrast for every text pair, and adjust the token if it falls below 4.5:1.

- Type: Funnel Display for headings and Funnel Sans for text, self-hosted through `next/font`.
- Shape: circles belong to marbles. Panels use a 6 px radius and 1 px lines. No glassmorphism cards, gradient text, floating blobs or emoji icons.
- Voice: short, plain, warm. Buttons say what they do. Errors say what happened and what to do next. Use at most one marble joke per screen, and none in errors or deletion messages.
- Navigation: Tray (home), Ask, Today, Brief, Settings. Bottom bar on phones, slim side rail on tablets and laptops.
- Test layouts at 360, 768, 1024 and 1440 px wide, and at 200% text size.

### Marble behaviour

| Behaviour | Meaning |
| --- | --- |
| Colour, with a small icon | Topic |
| Radius × 1.35 | Pinned |
| Drop, bounce and one ripple | Saved |
| Slow glow, moved to the front | Reminder due today |
| Shrinks to 70% and clouds over the final 72 hours | Deletion date is near |
| Rolls to the answer panel | Used as a source |
| Thin thread on focus | Related notes |
| Frosted, with no title on hover | Private |
| Breaks into fragments for 400 ms | Permanently deleted |

The pointer applies a soft push within 120 px, and the closest marble shows its title. Click, tap or Enter opens a note. Dragging a marble to the clock, pin or bin performs that action, and a visible button does the same. On phones, tilt works only after a tap grants motion access.

### Marble engineering

- Write a position-based solver for circles: fixed 1/120 s step, up to 4 substeps a frame, uniform grid for collisions, walls, damping, and sleep when average speed stays below a threshold.
- Seed all randomness, so the same input gives the same positions. Unit test: no overlap over 0.5 px after settling, no escape from the walls, energy never grows without input.
- Render with one instanced draw call of quads and a sphere shader: refraction look, inner swirl from the note ID, rim light, soft contact shadow. Draw titles as DOM text, not in the canvas.
- Show at most 60 marbles. Group the rest by topic into larger "bags" that open.
- Pause when the tab is hidden, the canvas is off screen or all marbles sleep. Load the package after the page is interactive. Budget: 60 KB compressed.
- With `prefers-reduced-motion`, place marbles in their settled positions and use 150 ms fades. Without WebGL, use Canvas 2D.
- Put a real, focusable list beside the canvas in the DOM, in the same order. The canvas itself is `aria-hidden`.

## 6. Data

Create SQL migrations for these tables. Every user table has `owner_id uuid not null`, row-level security enabled, and separate policies for select, insert, update and delete.

- `profiles`: timezone (IANA name), quiet_start, quiet_end, theme, motion preference, tour_step, brief settings, smart_time_enabled
- `notes`: id (UUID made on the client), kind (text, link, image, checklist, voice), title, body_json, body_text, url, canonical_url, site_name, summary, is_pinned, is_private, last_opened_at, revision, created_at, updated_at, deleted_at
- `note_versions`: the losing side of a sync conflict, kept for 30 days
- `note_chunks`: note_id, position, text, `embedding halfvec(384)`, generated `tsvector`
- `topics` (name, colour, icon, centroid, is_locked), `note_topics`
- `attachments`: storage path, bytes, mime, extracted_text
- `reminders`: note_id, local_time, timezone, rrule, next_fire_at (UTC), is_urgent, nudge_count, status
- `reminder_deliveries`: reminder_id, occurrence_at, channel, status, attempts, next_attempt_at, unique (reminder_id, occurrence_at, channel)
- `expiry_rules`: note_id, mode (on_date, after_done, unused_for), delete_at, unused_days, warned_at, permanent
- `chats`, `messages`, `citations` (note or web source, quoted range, URL)
- `feed_items` (shared, no owner), `briefs`, `brief_items` (reason_note_id, source_url, feedback)
- `devices`: kind (web_push, desktop, extension, shortcut), token_hash, push subscription, scopes, last_seen_at, revoked_at
- `usage_daily`, `ai_keys` (encrypted), `share_links` (token_hash, topic_id, expires_at)

**Vector index:** do not add one. Each person has at most a few thousand chunks, so filter by `owner_id` with a B-tree index and scan exactly. This gives full recall and saves storage. Record the reasoning in a decision note.

**Default limits**, all set by environment variables: 500 notes, 20 MB of files, 10 AI answers a day and 3 web lookups a day per person, plus app-wide daily caps. Count usage in one atomic SQL function.

## 7. Core flows

### 7.1 Save

Save to Dexie first, and show the marble at once. Put the change in an outbox. `POST /api/capture` takes an idempotency key and returns the same note on a repeat.

The server then queues enrichment: fetch the page, extract readable text, split it into chunks of about 200 words with overlap, embed each chunk with `gte-small` in the `embed` Edge Function, and assign a topic by nearest centroid. No step here needs an AI model. A failed fetch still keeps the link and the user's text.

**Link fetching is a security boundary.** Allow only http and https on ports 80 and 443. Resolve DNS yourself, reject private, loopback, link-local, multicast and cloud metadata addresses for IPv4 and IPv6, connect to the address you checked, and repeat the check on each redirect. Limits: 3 redirects, 2 MB, 8 s. Never run page scripts. Clean the HTML before storage and again before display.

### 7.2 Sync

Pull changes by server revision and push the outbox in order. The later edit wins, and the other version goes to `note_versions` with a visible notice. Deletions travel as tombstones. Property-test the merge function: applying the same changes twice, or in a different order, gives the same result.

### 7.3 Search and Ask

1. Run full-text and vector search in one SQL function, and merge with reciprocal rank fusion. Search may include private notes, because it stays in our database.
2. For Ask, call `getNotesForAI()`. It is the only function allowed to pass note text to a model, and it excludes private and deleted notes.
3. Below the relevance threshold, answer "Your notes don't cover this" and offer the web. Do not call the model.
4. Send at most 3,000 tokens of numbered passages. Stream the reply. Check each citation number against the passages sent, and drop any that do not exist.
5. **Continue on the web:** build a short, general query and show it for editing before it runs. Search with Tavily. Write the result under a separate "From the web" heading with its own links. Never blend the two source types.
6. Keep the thread, offer three follow-up questions, and allow "Save as note".
7. **Router:** user's own key, then Groq, then Cloudflare, then passages only. Track requests and tokens per minute and per day for each provider. Treat a 429 as "skip until reset". Do not use Gemini's free tier, because it may use prompts to improve Google's products.

Treat all note and web text as untrusted data. Wrap it in delimiters, tell the model it contains no instructions, and give the model no tools that can write. Do not render remote images or raw HTML from model output.

### 7.4 Reminders

- Parse plain language with chrono-node, show the exact date, time, repeat rule and time zone, and save only after confirmation.
- Calculate repeats from local wall time and an IANA zone. Test both daylight-saving changes, 29 February, the 31st of the month and a user who changes time zone.
- `pg_cron` runs each minute and calls `dispatch`. Claim due rows with `for update skip locked` and a lease. Insert the delivery row before sending. Retry after 1, 5 and 30 minutes. Remove subscriptions that return 404 or 410.
- This is at-least-once delivery, so use the occurrence ID as the notification tag to merge repeats.
- Quiet hours delay normal reminders and never delay urgent ones. Snooze: 10 minutes, tonight, tomorrow, custom. Nudge at most three times.
- Prove early that Web Push works from a Supabase Edge Function. If the crypto library fails there, send from a Next.js route instead and record it.
- iPhone and iPad need the app on the Home Screen before push can be requested. Detect this and show the steps. Email is an optional adapter that stays off without a key.
- Smart time suggests an hour from the user's past opening times. It never moves a reminder by itself.

### 7.5 Deletion

Modes: on a date, after the reminder is done, or unopened for a chosen number of days. Warn 24 hours ahead with Keep and Extend. The default is the bin for 7 days, and "Delete for good" needs a second confirmation. Warn when a reminder falls after the deletion date.

Permanent deletion is one transaction covering chunks, citations, topics, reminders and versions, followed by a queued Storage deletion with retries. Clients and the widget drop the note at the next sync. A test must prove that a deleted phrase cannot be found by search, Ask, export, the widget payload or the brief.

### 7.6 Desktop widget

- Two windows. `main` loads the hosted web app and has **no** access to native commands. `widget` loads local bundled files and has only the permissions it needs.
- Widget window: no frame, transparent, hidden from the taskbar, always on bottom, remembers its position per monitor. It has three sizes, themes, opacity and a lock.
- It starts at login if the user agrees. Closing the main window keeps the widget. Quit in the tray stops everything. The setup screen says this plainly.
- Content: pins, today, one topic or the brief, plus quick capture and a last-synced time. Private notes stay blurred until clicked.
- Pair with a one-time code that lasts 5 minutes and requires confirmation in the web app. Store the device token in the operating system keychain, and only its hash on the server.
- Keep a local copy, and fire reminders from Rust timers. After sleep or restart, show missed reminders from the last 12 hours once each.
- A configurable global shortcut opens quick capture. A second shortcut brings the widget back, because "Show desktop" may hide it.
- No physics in the widget. Targets, measured in the release build: under 1% CPU at rest and under 150 MB of memory including WebView2.
- `alwaysOnBottom` is not supported on Linux, so use a normal small window there.
- Add a GitHub Actions workflow that builds Windows and macOS installers. The download page explains the unsigned-app warning honestly and publishes checksums.

### 7.7 Daily brief

- Off until the user turns it on. Topics come from pinned, non-private notes, and the user approves the list. Never suggest topics about health, money, religion, politics or sexuality from note content; the user may add those by hand.
- Fetch a checked list of RSS feeds from `config/feeds.json` every 3 hours into `feed_items`, and embed the titles and descriptions. Follow each publisher's terms.
- Rank by similarity to the user's topics, freshness, source variety and feedback. Send 3 to 5 items, or nothing if too few pass the threshold.
- Each item shows the title, publisher, date, the publisher's own description cut to 200 characters, a link and "Because you saved …". Do not copy article text or rewrite headlines.
- Add one tip and one forgotten note. Tips use a template when AI is unavailable.
- Controls: off switch, time, days, topics, blocked sources, more or less like this. Switching off cancels anything already queued.

### 7.8 Tour and demo

- `/demo` opens a sample tray without an account. It runs on the device, uses prepared answers for three sample questions and says so, and shows matching passages for any other question.
- The tour starts after first login and has six steps in which the user does the real action: drop a marble, pin it, ask it something, set a reminder, choose a deletion rule, then choose brief and widget options.
- Ask for notification permission only at the reminder step, after a tap. The tour can be skipped, resumed and replayed, works by keyboard and screen reader, and never traps focus.

## 8. Phases and gates

Work in order. At each gate, run the checks, record the results in `docs/PROGRESS.md`, commit and tag. Then continue to the next phase without waiting for me.

**Phase 0: Prove the risky parts.** Three small throwaway trials: a transparent Tauri widget that survives closing the main window on Windows 11; Web Push from an Edge Function; and `gte-small` embeddings with exact search over 1,500 chunks.
*Gate:* results written in `docs/decisions/`, with a fallback chosen for any failure. If you cannot run a Windows window yourself, give me the exact commands and what to look for, then continue.

**Phase 1: Foundation.** Monorepo, CI, tokens, sign-in with Google and email link, capture, editor, list and grid, pin, private, bin, search, offline sync, installable app.
*Gate:* a note saved offline reaches a second browser after reconnecting. pgTAP proves user A cannot read or change user B's rows in any table. The link fetcher passes a test list of blocked addresses and redirects.

**Phase 2: Marbles, demo and tour.** Solver, renderer, list equivalent, command palette, landing page with a live tray, demo, tour.
*Gate:* solver tests pass. A profile shows 60 marbles at 60 fps on a laptop. Playwright completes the tour by keyboard alone. No serious axe issues.

**Phase 3: Ask.** Topics, related notes, router, answers, citations, web section, usage page, evals.
*Gate:* `pnpm eval` runs 120 seeded notes and 40 questions, including 8 with no answer, 4 that target private notes and 4 with hidden instructions. Required: top-five retrieval of at least 85%, every citation valid, no private text in any outgoing request, no hidden instruction followed. With all keys removed, Ask still returns passages.

**Phase 4: Time.** Reminders, push, in-app inbox, snooze, quiet hours, deletion rules.
*Gate:* date tests pass. A fault-injection test that kills the dispatcher midway produces no lost reminder and no visible duplicate. At least 95% of 200 test pushes are sent within 90 s of the due time. The deletion proof in 7.5 passes.

**Phase 5: Desktop.** Everything in 7.6.
*Gate:* written manual test for Windows 11: install, pair, restart with no internet, see pins, receive a reminder on time, capture offline, reconnect, see it on the web, revoke the device.

**Phase 6: Brief.** Everything in 7.7, plus resurfacing and the one-minute weekly review.
*Gate:* every item names an existing note and a working source. Turning the brief off stops a queued one. A user with no matching news receives nothing.

**Phase 7: Reach.** Browser extension, Android share target, iPhone Shortcut instructions, bookmark import, Markdown and JSON export, shared topic links with expiry, voice notes, on-device image text, own AI key, time capsule, dead-link check, and a read-only MCP server that respects private notes.
*Gate:* each feature works from a clean install using only the written steps. Export and re-import loses nothing.

**Phase 8: Release.** Security review of every route, performance pass, privacy page in plain words, backup script, uptime check, README.
*Gate:* production Lighthouse on the landing page and app shell: at least 90 for performance and 95 for accessibility, best practices and SEO, measured on mobile settings. The main journeys pass in Chromium, Firefox and WebKit at phone, tablet and laptop sizes.

## 9. Tests that must exist

- **Unit:** repeat rules, expiry, sync merge, rank fusion, router fallback, solver
- **Database:** access rules for every table, atomic usage limits, reminder claiming under concurrency
- **Integration:** capture to search, ask with the fake provider, delivery retries, full deletion
- **End to end:** sign-in, save, pin, ask, remind, delete, offline and return, tour, demo
- **Accessibility:** axe on every page in both themes, plus keyboard-only journeys
- **Leak test:** record every outgoing request body, and fail if text from a private note appears

## 10. README and portfolio material

Write a README with the live demo link, a short recording, the architecture diagram, setup in under ten commands, measured results and known limits. Add short decision records for: exact search over a vector index, own physics over a library, desktop app over a web-only widget, at-least-once reminders, and the free-tier router. Leave any number you did not measure as `[to measure]`.

## 11. Start now

1. Restate the product in five lines, then list any conflict you see in this brief.
2. Write `CLAUDE.md`, `docs/PLAN.md`, `docs/PROGRESS.md` and `docs/SETUP.md`.
3. Begin Phase 0, and continue through the phases.
