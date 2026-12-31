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
9. **Original design.** No corkboard, pushpins, yellow-and-black outlines or hard offset shadows.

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

Commands are added here as they start to exist. See `docs/PROGRESS.md`.
