# 0015: A front page that tells one story, and motion from the browser itself

**Decided:** 2027-01-02, after the owner asked for a more modern and interactive site.

- **Front page.** One sample thought goes from a note, to a marble, to its place, to an answer. The scene stays and changes as each chapter reaches the middle of the screen. The words say everything that the scene shows.
- **The two boxes are real.** "Paste any link" runs `readLink()` and "Say when" runs `readWhen()`, the same code as in the app. Both work in the browser and send nothing; a test checks it.
- **No animation library.** GSAP, Motion, Lenis and Three.js were considered and left out. CSS scroll timelines are in every current browser (MDN: Baseline since October 2026), follow the scrollbar without a script, and add nothing to download. Smooth-scroll libraries also take the scrollbar away from people. An older browser shows every part in its final place. The only script is an observer that says which chapter is in view.
- **Text is never hidden until it is reached.** Words move or darken between two colours that are both readable. So searching the page, printing and slow devices all work.
- **Glass pictures** in `public/glass` are made by the tray's own renderer (`pnpm --filter @keepmarble/web glass`, needs a graphics card), so the site has the same marbles as the app. Clouded means private and half-clouded means leaving, as in the tray.
- **Styles.** `site.css` has the public pages, `app.css` the arrival of screens, dialogs, the view switch and the names of icons. A name exists only while it shows: hidden ones widened the page at 200% text, which a test caught.
- **Left out on purpose:** buttons that move towards the pointer, because a moving target is harder to press; a marble cursor; and sound.
