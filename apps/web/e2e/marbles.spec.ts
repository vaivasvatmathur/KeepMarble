import { expect, test, type Page } from "@playwright/test";
import { newEmail, note, save, signIn, synced } from "./helpers";

interface Handle { where(id: string): { x: number; y: number; r: number } | null; resting: boolean }
const canvas = (page: Page) => page.locator(".stage canvas");
const at = async (page: Page, id: string) => {
  const spot = await canvas(page).evaluate((el, i) => (el as unknown as { tray: Handle }).tray.where(i), id);
  const box = (await canvas(page).boundingBox())!;
  return spot && { x: box.x + spot.x, y: box.y + spot.y, r: spot.r };
};
const resting = (page: Page) => canvas(page).evaluate((el) => (el as unknown as { tray: Handle }).tray.resting);
async function open(page: Page) {
  await page.goto("/demo");
  await expect(canvas(page)).toHaveAttribute("data-ready", /./);
  await canvas(page).scrollIntoViewIfNeeded();
  await expect.poll(() => resting(page)).toBe(true);
}
async function dragTo(page: Page, id: string, zone: string) {
  const from = (await at(page, id))!;
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(from.x + 20, from.y - 20, { steps: 3 });
  const box = (await page.getByText(zone).boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, { steps: 8 });
  await page.mouse.up();
}

test("the demo sends nothing to any other site or to the API", async ({ page }) => {
  const outside: string[] = [];
  page.on("request", (r) => {
    const u = new URL(r.url());
    if (u.protocol.startsWith("http") && (u.port !== "3000" || u.pathname.startsWith("/api") || r.method() !== "GET")) outside.push(`${r.method()} ${r.url()}`);
  });
  await open(page);
  await save(page, "My own demo note");
  await expect(note(page, "My own demo note")).toBeVisible();
  await page.getByRole("button", { name: "What could I give Asha?" }).click();
  await expect(page.getByText("We wrote this sample answer in advance")).toBeVisible();
  await page.getByRole("link", { name: "[2]" }).click();
  await expect(page.getByLabel("Title", { exact: true })).toHaveValue("Fern care");
  await page.waitForTimeout(1000);
  expect(outside).toEqual([]);
});

test("the demo answers other questions with passages, never invents, and starts over", async ({ page }) => {
  await open(page);
  const ask = async (q: string) => {
    await page.getByLabel("Ask your notes").fill(q);
    await page.getByRole("button", { name: "Ask", exact: true }).click();
  };
  await ask("How high is my desk?");
  await expect(page.getByRole("link", { name: "Desk height" })).toHaveCount(2);
  await ask("What is the capital of Peru?");
  await expect(page.getByText("Your notes don’t cover this.")).toBeVisible();
  await ask("cabin wifi password");
  await expect(page.getByText("Your notes don’t cover this.")).toBeVisible();
  await page.getByRole("button", { name: "Move Desk height to the bin" }).click();
  await expect(note(page, "Desk height")).toHaveCount(0);
  await page.getByRole("button", { name: "Start over" }).click();
  await expect(note(page, "Desk height")).toBeVisible();
});

test("sources roll to the answer's side, even from under the pile", async ({ page }) => {
  await open(page);
  // The oldest notes lie at the bottom.
  await page.getByLabel("Ask your notes").fill("book swap");
  await page.getByRole("button", { name: "Ask", exact: true }).click();
  const box = (await canvas(page).boundingBox())!;
  await expect.poll(() => resting(page)).toBe(false);
  await expect.poll(() => resting(page), { timeout: 12_000 }).toBe(true);
  expect((await at(page, "sample-swap"))!.x).toBeGreaterThan(box.x + box.width * 0.75);
});

test("a device without a real graphics card gets the light marbles", async ({ page }) => {
  await open(page);
  const card = await page.evaluate(() => {
    const gl = document.createElement("canvas").getContext("webgl2"), info = gl?.getExtension("WEBGL_debug_renderer_info");
    return gl && info ? String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)) : "";
  });
  await expect(canvas(page)).toHaveAttribute("data-ready", !card || /swiftshader|llvmpipe/i.test(card) ? "canvas" : "webgl");
});

test("a note that has focus before the marbles arrive still shows its title on them", async ({ page }) => {
  await page.addInitScript(() => { window.requestIdleCallback = (then) => window.setTimeout(() => then({ didTimeout: true, timeRemaining: () => 0 }), 2500); });
  await page.goto("/demo");
  await note(page, "Rye bread").getByRole("link").focus();
  await expect(canvas(page)).not.toHaveAttribute("data-ready", /./);
  await expect(canvas(page)).toHaveAttribute("data-ready", /./);
  await expect(page.locator(".marble-title")).toHaveText("Rye bread");
  await expect(page.locator(".marble-title")).toBeVisible();
});

// Endless movement is hard on some readers, and makes the browser draw the whole page again and again.
test("nothing keeps moving by itself", async ({ page }) => {
  const endless = () => page.evaluate(() => document.getAnimations().filter((a) => Number(a.effect?.getComputedTiming().endTime) > 5000).map((a) => (a as CSSAnimation).animationName));
  for (const path of ["/", "/demo"]) {
    await page.goto(path);
    await expect(canvas(page).first()).toHaveAttribute("data-ready", /./);
    await expect(page.locator(".marble-glow").first()).toBeAttached();
    expect(await endless(), path).toEqual([]);
  }
  await signIn(page, newEmail());
  await save(page, "Tour note");
  await synced(page);
  await expect(page.locator(".spot")).toBeAttached();
  expect(await endless(), "the tour").toEqual([]);
});

test("a new note falls in, then the tray rests and stops drawing", async ({ page }) => {
  await open(page);
  await save(page, "Falling note");
  await expect.poll(() => resting(page)).toBe(false);
  await expect.poll(() => resting(page), { timeout: 12_000 }).toBe(true);
});

test("dragging pins and bins, and a click opens the note", async ({ page }) => {
  await open(page);
  const small = (await at(page, "sample-dal"))!.r;
  await dragTo(page, "sample-dal", "Drop to pin");
  await expect(note(page, "Red lentil dal")).toContainText("Pinned");
  await expect.poll(async () => (await at(page, "sample-dal"))!.r / small).toBeGreaterThan(1.25);
  await expect.poll(() => resting(page), { timeout: 12_000 }).toBe(true);
  await dragTo(page, "sample-tomato", "Drop to be reminded");
  await page.getByRole("dialog").getByRole("button", { name: "Tomorrow", exact: true }).click();
  await page.getByRole("button", { name: "Save reminder" }).click();
  await expect(note(page, "Tomato seedlings")).toContainText("Reminder");
  await expect.poll(() => resting(page), { timeout: 12_000 }).toBe(true);
  await dragTo(page, "sample-knife", "Drop to bin");
  await expect(note(page, "Sharpen the knives")).toHaveCount(0);
  await expect.poll(() => resting(page), { timeout: 12_000 }).toBe(true);
  const spot = (await at(page, "sample-dal"))!;
  await page.mouse.click(spot.x, spot.y);
  await expect(page.getByLabel("Title", { exact: true })).toHaveValue("Red lentil dal");
});

test("a private marble does not show its title, and list focus shows the marble's", async ({ page }) => {
  await open(page);
  const label = page.locator(".marble-title");
  const spot = (await at(page, "sample-wifi"))!;
  await page.mouse.move(spot.x, spot.y);
  await expect(label).toHaveText("Private note");
  await page.mouse.move(0, 0);
  await page.getByRole("link", { name: "Tomato seedlings" }).focus();
  await expect(label).toHaveText("Tomato seedlings");
});

test("the marbles and the list have the same order", async ({ page }) => {
  await open(page);
  const names = await page.getByRole("list", { name: "Notes" }).getByRole("listitem").getByRole("link").allTextContents();
  expect(names.slice(0, 4)).toEqual(["Squeaky bike brake", "Send the plumber’s invoice", "Rye bread", "Gift ideas for Asha"]);
  await expect(page.locator(".marble-glow")).toHaveCount(2);
});

test("more than 60 notes go into a bag that opens", async ({ page }) => {
  await open(page);
  await page.evaluate(async () => {
    const ask = <T>(r: IDBRequest<T>) => new Promise<T>((done, fail) => { r.onsuccess = () => done(r.result); r.onerror = () => fail(r.error); });
    const db = await ask(indexedDB.open("demo-none".replace("demo-none", "keepmarble-demo")));
    const store = db.transaction("notes", "readwrite").objectStore("notes");
    const base = await ask(store.get("sample-desk"));
    for (let i = 0; i < 80; i++) await ask(store.put({ ...base, id: `extra-${i}`, title: `Extra ${i}`, updated_at: new Date(1e12 + i).toISOString() }));
    db.close();
  });
  await page.reload();
  const bag = page.getByRole("list", { name: "Bags" }).getByRole("button");
  await expect(bag).toHaveText(/^\d+ more in Work$/);
  await expect(page.getByRole("list", { name: "Notes" }).getByRole("listitem")).toHaveCount(102);
  const count = Number((await bag.textContent())!.split(" ")[0]);
  await bag.click();
  await expect(page.getByRole("list", { name: "Notes" }).getByRole("listitem")).toHaveCount(count);
  await page.getByRole("button", { name: "Show all notes" }).click();
  await expect(page.getByRole("list", { name: "Notes" }).getByRole("listitem")).toHaveCount(102);
});

test("with reduced motion, marbles are placed and never animate", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await open(page);
  await save(page, "Still note");
  await expect(note(page, "Still note")).toBeVisible();
  for (let i = 0; i < 10; i++) {
    expect(await resting(page)).toBe(true);
    await page.waitForTimeout(40);
  }
});

test("without WebGL, the tray still draws", async ({ page }) => {
  await page.addInitScript(() => {
    const real = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, kind: string, ...rest: unknown[]) {
      return kind.startsWith("webgl") ? null : (real as (...a: unknown[]) => unknown).call(this, kind, ...rest);
    } as typeof real;
  });
  await open(page);
  await expect(canvas(page)).toHaveAttribute("data-ready", "canvas");
  const painted = await canvas(page).evaluate((el) => {
    const c = el as HTMLCanvasElement;
    return c.getContext("2d")!.getImageData(0, 0, c.width, c.height).data.some((v) => v > 0);
  });
  expect(painted).toBe(true);
});
