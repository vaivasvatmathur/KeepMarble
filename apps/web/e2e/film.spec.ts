/**
 * Films the tour from the real app: RECORD=1 pnpm e2e film
 * The browser sends its picture as it changes. A second page then draws pictures, pointer and words
 * together and records them, so no video program is needed.
 */
import { writeFileSync } from "node:fs";
import { expect, test, type Locator, type Page } from "@playwright/test";
import { newEmail, signIn } from "./helpers";

test.skip(!process.env.RECORD, "only on request");
const W = 1280, H = 720, BAR = 80;
type Move = { from: number; to: number; x0: number; y0: number; x1: number; y1: number };
type Words = { at: number; title: string; where: string };

test("film the tour", async ({ browser }) => {
  test.setTimeout(400_000);
  const page = await (await browser.newContext({ viewport: { width: W, height: H }, colorScheme: "light" })).newPage();
  await signIn(page, newEmail());
  const moves: Move[] = [], clicks: number[] = [], words: Words[] = [], frames: { at: number; data: string }[] = [];
  let x = W / 2, y = H / 2;
  const cdp = await page.context().newCDPSession(page);
  cdp.on("Page.screencastFrame", (f) => {
    frames.push({ at: f.metadata.timestamp! * 1000, data: f.data });
    void cdp.send("Page.screencastFrameAck", { sessionId: f.sessionId }).catch(() => undefined);
  });
  const rest = (ms: number) => page.waitForTimeout(ms);
  const say = (title: string, where: string) => void words.push({ at: Date.now(), title, where });
  const point = async (to: Locator) => {
    await to.scrollIntoViewIfNeeded();
    await rest(350);
    const box = (await to.boundingBox())!;
    const x1 = box.x + Math.min(box.width / 2, 160), y1 = box.y + box.height / 2, from = Date.now(), ms = 750;
    const x0 = x, y0 = y;
    moves.push({ from, to: from + ms, x0, y0, x1, y1 });
    for (let t = 0; t < 1; t = Math.min(1, (Date.now() - from) / ms)) {
      const e = t * t * (3 - 2 * t);
      await page.mouse.move(x0 + (x1 - x0) * e, y0 + (y1 - y0) * e);
      await rest(16);
    }
    await page.mouse.move(x1, y1);
    [x, y] = [x1, y1];
    await rest(450);
  };
  const press = async (to: Locator) => {
    await point(to);
    clicks.push(Date.now());
    await page.mouse.down();
    await rest(70);
    await page.mouse.up();
  };
  const button = (name: string | RegExp, on: Page | Locator = page) => on.getByRole("button", { name, exact: typeof name === "string" }).first();
  const link = (name: string) => page.getByRole("navigation", { name: "Main" }).getByRole("link", { name });

  await page.goto("/app");
  await expect(page.locator("[data-dim]")).toBeVisible();
  await cdp.send("Page.startScreencast", { format: "jpeg", quality: 88, maxWidth: W, maxHeight: H, everyNthFrame: 2 });
  const start = Date.now();
  say("Save a thought", "The box at the top of your tray");
  await rest(1600);
  await press(page.locator("#capture"));
  await page.keyboard.type("Lemon cake for Sunday: two lemons, 200 g sugar", { delay: 38 });
  await press(button("Save note"));
  await rest(2200);
  say("Pin it first", "The pin under a note");
  await press(page.locator("[data-tour=pin]").first());
  await rest(1800);
  say("Ask your notes", "Ask, in the bar on the left");
  await press(link("Ask"));
  await rest(900);
  await press(page.locator("#question"));
  await page.keyboard.type("How many lemons for the cake?", { delay: 38 });
  await press(button("Ask"));
  await rest(2600);
  say("Get a reminder", "The clock under a note");
  await press(link("Tray"));
  await rest(900);
  await press(page.locator("[data-tour=remind]").first());
  await rest(500);
  await press(page.getByLabel("When? Say it your way"));
  await page.keyboard.type("saturday at 10", { delay: 60 });
  await rest(1300);
  await press(button("Save reminder"));
  await rest(1500);
  say("Let a note go by itself", "Open the note, then Set a deletion rule");
  await press(page.locator("[data-tour=open]").first());
  await rest(900);
  await press(button("Set a deletion rule"));
  await rest(1300);
  await press(button("Save rule"));
  await rest(1500);
  say("Find anything", "The search box above your notes");
  await press(link("Tray"));
  await rest(700);
  await press(page.getByRole("searchbox"));
  await page.keyboard.type("lemon", { delay: 70 });
  await rest(1200);
  say("Keep it private", "The lock under a note. AI never sees it");
  await press(button(/ private$/));
  await rest(1500);
  say("Throw it away", "The bin under a note. Undo brings it back");
  await press(button(/^Move .+ to the bin$/));
  await rest(1300);
  await press(button("Undo"));
  await rest(1600);
  say("See this again", "Settings, in the bar on the left");
  await press(link("Settings"));
  await rest(600);
  await point(button("Watch the video").last());
  await rest(1800);
  await cdp.send("Page.stopScreencast");
  const end = Date.now();
  expect(frames.length).toBeGreaterThan(100);

  const room = await (await browser.newContext()).newPage();
  await room.goto("/demo");
  await room.evaluate(() => { (window as unknown as { film: unknown[] }).film = []; });
  for (let i = 0; i < frames.length; i += 40)
    await room.evaluate((some) => (window as unknown as { film: unknown[] }).film.push(...some), frames.slice(i, i + 40).map((f) => ({ at: f.at - start, data: f.data })));
  const less = <T extends object>(o: T): T => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, ["at", "from", "to"].includes(k) ? (v as number) - start : v])) as T;
  const made = await room.evaluate(async ({ W, H, BAR, moves, clicks, words, total }) => {
    const film = (window as unknown as { film: { at: number; data: string }[] }).film;
    const canvas = document.createElement("canvas");
    Object.assign(canvas, { width: W, height: H + BAR });
    canvas.style.cssText = "position:fixed;inset:0;z-index:99";
    document.body.append(canvas);
    const c = canvas.getContext("2d")!, font = getComputedStyle(document.body).fontFamily;
    const picture = async (i: number) => createImageBitmap(new Blob([Uint8Array.from(atob(film[i]!.data), (s) => s.charCodeAt(0))], { type: "image/jpeg" }));
    const ahead = new Map<number, Promise<ImageBitmap>>();
    const type = ["video/mp4;codecs=avc1.640028", "video/mp4;codecs=avc1.42E01F", "video/mp4"].find((t) => MediaRecorder.isTypeSupported(t));
    if (!type) throw new Error("This browser cannot make mp4");
    const recorder = new MediaRecorder(canvas.captureStream(30), { mimeType: type, videoBitsPerSecond: 900_000 });
    const parts: Blob[] = [];
    recorder.ondataavailable = (e) => parts.push(e.data);
    let now = -1, shown: ImageBitmap | null = null, poster = "";
    const draw = (t: number) => {
      if (shown) c.drawImage(shown, 0, 0, W, H);
      const say = words.findLast((w) => w.at <= t) ?? words[0]!, n = words.indexOf(say);
      c.fillStyle = "#0e1916";
      c.fillRect(0, H, W, BAR);
      c.fillStyle = "#ffc968";
      c.fillRect(0, H, (W * t) / total, 4);
      c.textBaseline = "middle";
      c.font = `600 26px ${font}`;
      c.fillText(`${n + 1}`, 32, H + 42);
      c.fillStyle = "#edf1ef";
      c.fillText(say.title, 64, H + 42);
      const wide = c.measureText(say.title).width;
      c.font = `400 22px ${font}`;
      c.fillStyle = "#a3b0ab";
      c.fillText(say.where, 88 + wide, H + 43);
      const m = moves.findLast((o) => o.from <= t), first = moves[0]!;
      const p = m ? Math.min(1, (t - m.from) / (m.to - m.from)) : 0, e = p * p * (3 - 2 * p);
      const x = m ? m.x0 + (m.x1 - m.x0) * e : first.x0, y = m ? m.y0 + (m.y1 - m.y0) * e : first.y0;
      const hit = clicks.findLast((k) => k <= t && t - k < 500);
      if (hit !== undefined) {
        const part = (t - hit) / 500;
        c.globalAlpha = 1 - part;
        c.strokeStyle = "#e59a1c";
        c.lineWidth = 5;
        c.beginPath();
        c.arc(x, y, 10 + part * 34, 0, 7);
        c.stroke();
        c.globalAlpha = 1;
      }
      c.save();
      c.translate(x, y);
      c.scale(1.7, 1.7);
      c.fillStyle = "#111614";
      c.strokeStyle = "#fff";
      c.lineWidth = 1.5;
      c.lineJoin = "round";
      c.beginPath();
      for (const [px, py] of [[0, 0], [0, 17], [4.2, 13.2], [7, 19.5], [9.8, 18.2], [7.1, 12.2], [12.5, 11.8]] as const) c.lineTo(px, py);
      c.closePath();
      c.fill();
      c.stroke();
      c.restore();
    };
    shown = await picture(0);
    draw(0);
    recorder.start();
    const began = performance.now();
    for (;;) {
      const t = performance.now() - began;
      if (t > total) break;
      let want = Math.max(now, 0);
      while (want + 1 < film.length && film[want + 1]!.at <= t) want++;
      for (let i = want; i < Math.min(want + 6, film.length); i++) if (!ahead.has(i)) ahead.set(i, picture(i));
      if (want !== now) {
        const next = await ahead.get(want)!;
        for (const [i, old] of ahead) if (i < want) { ahead.delete(i); void old.then((b) => b !== next && b.close()); }
        shown = next;
        now = want;
      }
      draw(t);
      if (!poster && t > 900) poster = canvas.toDataURL("image/jpeg", 0.85);
      await new Promise(requestAnimationFrame);
    }
    await new Promise<void>((done) => { recorder.onstop = () => done(); recorder.stop(); });
    const bytes = new Uint8Array(await new Blob(parts).arrayBuffer());
    let text = "";
    for (let i = 0; i < bytes.length; i += 30_000) text += String.fromCharCode(...bytes.subarray(i, i + 30_000));
    return { film: btoa(text), poster: poster.split(",")[1]!, type };
  }, { W, H, BAR, moves: moves.map(less), clicks: clicks.map((k) => k - start), words: words.map(less), total: end - start });
  writeFileSync("public/tour/tour.mp4", Buffer.from(made.film, "base64"));
  writeFileSync("public/tour/poster.jpg", Buffer.from(made.poster, "base64"));
  writeFileSync("src/components/tour-chapters.json", `${JSON.stringify(words.map((w) => ({ at: Math.round((w.at - start) / 100) / 10, title: w.title, where: w.where })), null, 2)}\n`);
  console.log(made.type, `${((end - start) / 1000).toFixed(1)} s`, `${frames.length} pictures`, `${(made.film.length * 0.75 / 1e6).toFixed(1)} MB`);
});
