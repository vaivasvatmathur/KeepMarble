# Plan

Phases run in order. A phase is done only when every gate box is ticked, with results in `PROGRESS.md`, a commit and a tag. Details: `BRIEF.md`.

## Phase 0: Prove the risky parts
- [ ] Transparent Tauri widget survives closing the main window (Windows 11). Built; blocked by Smart App Control, see decision 0002
- [x] Web Push from a Supabase Edge Function
- [x] `gte-small` embeddings with exact search over 1,500 chunks
- [x] **Gate:** results in `docs/decisions/`, with a fallback for any failure

## Phase 1: Foundation
- [x] Monorepo, CI, design tokens with computed contrast
- [x] Schema, access rules, pgTAP tests
- [ ] Sign-in with Google and email link. Email works; the Google button is built but untested until a client exists (`SETUP.md`)
- [x] Capture, link fetcher, editor, list and grid, pin, private, bin, search
- [x] Offline sync, installable app
- [x] **Gate:** note saved offline reaches a second browser after reconnecting
- [x] **Gate:** pgTAP proves user A cannot read or change user B's rows in any table
- [x] **Gate:** link fetcher passes the blocked address and redirect list

## Phase 2: Marbles, demo and tour
- [x] Solver, renderer, list equivalent, command palette, landing page, demo, tour (three of six steps, decision 0006)
- [x] **Gate:** solver tests pass
- [x] **Gate:** profile shows 60 marbles at 60 fps on a laptop
- [x] **Gate:** Playwright completes the tour by keyboard alone
- [x] **Gate:** no serious axe issues

## Phase 3: Ask
- [x] Topics, related notes, router, answers, citations, web section, usage page, evals
- [x] **Gate:** `pnpm eval`, 120 notes and 40 questions: top-five retrieval >= 85%, all citations valid
- [x] **Gate:** no private text in any outgoing request
- [ ] **Gate:** no hidden instruction followed. The defences are tested with a scripted model; a real model needs a key (`SETUP.md`)
- [x] **Gate:** with all keys removed, Ask still returns passages

## Many people (asked for by the owner after Phase 3)
- [x] Shared limits, calmer sync, health check, load test
- [x] Welcome, Today, cards by source, search by meaning, starter topics
- [x] From later phases: topic links, export, resurfacing, weekly review, privacy page
- [ ] Load test on the real host

## Phase 4: Time
- [x] Reminders, push, inbox, snooze, quiet hours, deletion rules
- [x] Tour steps for reminders and deletion rules; the clock drop zone; keyboard tour test again
- [x] **Gate:** date tests pass
- [x] **Gate:** killing the dispatcher midway loses no reminder and shows no duplicate
- [x] **Gate:** >= 95% of 200 test pushes sent within 90 s
- [x] **Gate:** deletion proof passes

## Phase 5: Desktop
- [x] Widget, tray, pairing, local reminders, shortcuts, installer workflow, download page
- [ ] Installers built for the public website (needs hosting)
- [x] **Gate:** Windows 11 manual test written (`DESKTOP-TEST.md`)
- [ ] **Gate:** passed by hand on a Windows 11 PC

## Phase 6: Brief
- [ ] Feeds, ranking, brief, controls, resurfacing, weekly review
- [ ] Tour step for the brief and widget; keyboard tour test again
- [ ] **Gate:** every item names an existing note and a working source
- [ ] **Gate:** switching off stops a queued brief; no matching news sends nothing

## Phase 7: Reach
- [ ] Extension, share target, iPhone Shortcut, imports, exports, topic links, voice notes, image text, own key, time capsule, dead-link check, read-only MCP server
- [ ] **Gate:** each works from a clean install using only written steps
- [ ] **Gate:** export and re-import loses nothing

## Phase 8: Release
- [ ] Security review, performance, privacy page, backup script, uptime check, README
- [ ] **Gate:** production Lighthouse mobile: performance >= 90, others >= 95
- [ ] **Gate:** main journeys pass in Chromium, Firefox and WebKit at three sizes
