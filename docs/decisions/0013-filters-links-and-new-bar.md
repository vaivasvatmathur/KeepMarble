# 0013: Filter bar, links with logos, a floating menu and new glass

**Decided:** 2027-01-01, after the owner's comments on 0012.

- **Filter bar.** Kinds, states, sites and a person's own words or websites, each with its count. Until someone edits it, up to three more sites they save from join by themselves. Their own bar is kept in the local `bar` table, so it does not reach their other devices. The reference picture had square boxes with black outlines; ours are glass tiles, because rule 9 rules those out.
- **Links.** `readLink()` says what a link is from its address alone: no request, so it works offline and for private notes. Look-alike hosts are not matched.
- **Logos** come from simple-icons (CC0), a development dependency. `pnpm --filter @keepmarble/web logos` writes only the 50 we use into `src/lib/logos.ts`. LinkedIn and Amazon are not in that collection, so they get a tile with letters, as unknown sites do. We never fetch a site's own icon: that would tell it who saved the link. The marks belong to their owners and only show where a link goes.
- **Menu.** A bar that floats at the top, and a dock at the bottom on phones. One marker slides to the open page. Focused things keep clear of both (a browser test checks it).
- **Buttons** lift and take colour under the pointer, and light spreads from the spot that was pressed. Only the pressed button is clipped (`data-pressed`): clipping all of them cost about a third of the frame rate on a full board with a slow processor.
- **Marbles.** A ribbon core and fine threads, met by a bent line of sight, so stripes have hard edges. An ordinary screen is drawn at twice its pixels and averaged by the browser.
