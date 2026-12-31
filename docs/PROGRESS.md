# Progress

**Current phase:** 0, prove the risky parts. No gate has passed yet.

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
- The Tauri trial needs Rust and the MSVC build tools (see `SETUP.md`).
