# 0007: A new look, replacing parts of section 5 of the brief

*Surface colours and the note cards changed again in 0011, and the type in 0012.*

**Why.** The owner saw the first design on 31 December 2026 and called it "very simple, basic and kiddish", and asked for "modern, professional and stylish". That request replaces the brief's palette, typefaces and icons-on-marbles. The rest of section 5 still holds: 1 px lines, no glassmorphism, no gradient text, no blobs, no emoji, circles belong to marbles.

**What changed**

| Before | Now |
| --- | --- |
| Pale green surfaces, saturated glass | Neutral surfaces, deeper jewel colours, controls in black and white |
| Solid coloured balls with large icons | Clear glass with a coloured twist inside, on a dark shelf in both themes, throwing coloured light |
| Icon on each marble | Topic name and colour dot beside each note, and topic filters. Names in words tell topics apart better than an icon of 12 px |
| Funnel Display and Funnel Sans | Instrument Sans |
| 6 px panels | 10 px panels, 7 px controls |
| Slim rail on every wide screen | Slim rail from 768 px, rail with names from 1280 px |

**Kept.** Every marble meaning, its words in `wordsFor()`, the contrast tests, and all control names, so the browser tests did not need weaker checks.

The pictures on the landing page are real screenshots of the demo. Remake them with `$env:LOOK=1; pnpm e2e look` in `apps/web`.
