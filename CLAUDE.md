# Keepmarble

Keep every thought. Lose no marbles. Save anything, get it back on time, and ask it questions.

Read `docs/PROGRESS.md` first: it holds the current state. `docs/BRIEF.md` is the full specification, `docs/PLAN.md` the gates.

## Rules that never bend

1. **Free only.** No pricing, plans, upgrades, ads, payment code or third-party trackers.
2. **Private means private.** `is_private` notes never reach an AI provider, web search, the brief, email or a share link. Enforced in SQL and in `getNotesForAI()`, the only function that may pass note text to a model. Embeddings of private notes are allowed (made inside our Supabase project). Their reminders say only "You have a reminder".
3. **Motion carries information**, and everything motion shows is also text.
4. **The app works without AI.** Every AI key may be missing.
5. **Offline first.** Create, edit, pin, delete and browse work with no connection.
6. **No invented facts.** Report only measured numbers; otherwise write `[to measure]`.
7. **No secrets in the client or git.** `.env.example` is complete; env is validated with zod at startup.
8. **WCAG 2.2 AA** in every phase.
9. **Original design.** Notes hang on our own felt board, held by glass marbles (owner's request, decision 0011). No cork, office pushpins, yellow-and-black outlines or hard offset shadows.

## Conventions

- `packages/core` and the solver in `packages/marbles` are pure: time and random seeds are arguments. Never call `Date.now()` or `Math.random()` there.
- Every user table has `owner_id uuid not null`, RLS, and separate select, insert, update and delete policies.
- No vector index: filter by owner, scan exactly.
- Note and web text is untrusted data. Models get no write tools; model output never renders raw HTML or remote images.
- Every script must work in PowerShell. No bash-only npm scripts.
- Check current official docs before using a library API. Record version deviations in `docs/decisions/`.
- Write the test with the feature. Run typecheck, lint and tests before each small conventional commit.
- Never weaken a test, disable a rule or swallow an error to pass a gate. Record failures with evidence in `docs/PROGRESS.md`.
- If the same fix fails twice: stop, rank likely causes by probability and cost, test the cheapest first.
- Ask the owner only about accounts or keys, spending money, or conflicts between rules.
- Copy is short, plain and warm. At most one marble joke per screen, none in errors or deletion messages.

## Commands

| Command | Does |
| --- | --- |
| `pnpm db:start` / `pnpm db:stop` | Local Supabase in Docker. Start Docker Desktop from a normal terminal, not from inside the Claude app |
| `pnpm env:local` | Writes `apps/web/.env.local` from the local stack |
| `pnpm push:keys` | Makes the notification keys in the local database. Once for each new database |
| `pnpm dev` | Web app on http://localhost:3000. Sign-in emails: http://127.0.0.1:54324 |
| `pnpm typecheck`, `pnpm lint`, `pnpm test` | Checks |
| `pnpm db:test` | pgTAP |
| `pnpm eval` | Ask: 120 notes, 40 questions. With `GROQ_API_KEY` set it uses the real model. `$env:TUNE=1; pnpm eval tune` prints distances |
| `pnpm --filter @keepmarble/desktop e2e` | The widget's screens in a browser. `cargo test` in `apps/desktop/logic` tests its rules. The real program is tried by GitHub (`desktop.yml`), because this PC blocks unsigned programs |
| `pnpm load` | Load test, local stack only. Removes the people it makes |
| `pnpm --filter @keepmarble/web build`, then `pnpm e2e` | Browser tests, on the production build. In `apps/web`: `$env:SOFT=1; pnpm e2e` leaves the graphics card out (`imitated` pretends to have one: heavy, add `--workers=1`), `$env:SPEED=1; pnpm e2e speed` measures the frame rate, `$env:LOOK=1; pnpm e2e look` takes pictures, `$env:RECORD=1; pnpm e2e film` films the tour again |

## Easy to get wrong

- Change notes only through `apps/web/src/local/notes.ts`. An outbox entry that was sent must never be edited.
- The merge rule lives twice and must match: `packages/core/src/sync.ts` and `push_note` in SQL.
- Anything that leaves the database about a note reads `private.shareable_notes`.
- After changing a screen that the tour shows, film it again: the script writes the video, its poster and the chapter times together.
- Every wait uses `Loader`, `Opening`, `Spin` or `BlankNotes` from `apps/web/src/components/loader.tsx`, with words that say what it waits for.
- `src/lib/logos.ts` is generated: change `scripts/logos.mjs` and run `pnpm --filter @keepmarble/web logos`. Never fetch a site's own icon.
- Filter choices are text ids (`src/lib/filters.ts`), kept only on the device. What a link is comes from `readLink()`, without a request.
- Never give every button `overflow`, `isolation` or a filter: each becomes a layer, and a full board has hundreds.
- Headings use Gloock, which has one weight: never make them bold or smaller than 20 px.
- Tour steps live in `apps/web/src/components/tour.tsx`. A step must be a real action that works; Phase 6 adds the last one.
- Every API route starts with `guard()` in `apps/web/src/server/guard.ts`. A new kind needs a `<kind>_per_minute` row in `private.settings`.
- A share link lists its notes when it is made. Never let later notes join by themselves.
- `note.marks` never syncs. Topics are copied from the server into their own tables and joined by `notesWithTopics()`. Due and delete dates come from the local `reminders` and `expiries` tables; only the demo sets them on the note.
- Change reminders and deletion rules only through `apps/web/src/local/time.ts`. It queues the server call in `calls`; every such function must be safe to repeat.
- Repeat rules live twice and must match: `packages/core/src/remind.ts` and `private.next_occurrence`. The core test writes the shared cases in `supabase/tests/repeat_vectors.test.sql`.
- A new push service needs a row in `private.push_hosts`. Without that list, a made-up address could reach our own network.
- Browser code may import `@keepmarble/ai/query`, never `@keepmarble/ai`.
- The browser tests start two servers: port 3000 with a scripted model, port 3001 with no AI keys.
- Anything the marbles show must also be in `wordsFor()`.
- The 2D marbles are painted once and copied at whole pixels. Turning or scaling a copy is about four times slower without a graphics card.
- The desktop app: a new command must be listed in `build.rs`, in `capabilities/widget.json` and in `main.rs`. Never give the `main` window a capability. What the widget receives is decided in `desktop_sync` in SQL.
- A change to `supabase/templates` or `config.jsonc` works only after `pnpm db:stop` and `pnpm db:start`.
- A new public table needs a seeded row in `supabase/tests/access.test.sql`; the test fails without one.
