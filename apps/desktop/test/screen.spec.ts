import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";

/** The widget's own files in a browser, with the native side played by a script. The real one is tested in journey.mjs. */
const at = (minutes: number) => new Date(Date.now() + minutes * 60_000).toISOString();
const note = (id: string, title: string, more = {}) => ({ id, title, text: "", url: null, is_private: false, is_pinned: true, in_topic: false, updated_at: at(-60), ...more });
const view = (more = {}, options = {}) => ({
  link: "connected", problem: null, autostart: false, site: "https://keepmarble.example", now: Math.floor(Date.now() / 1000), ...more,
  saved: { last_sync: Math.floor(Date.now() / 1000), waiting: [], answers: [], rung: {},
    copy: { topics: [{ id: "t", name: "Kitchen" }],
      notes: [note("1", "Sourdough, second try", { text: "Less water, longer rest. Fold it every thirty minutes." }), note("2", "My secret plan", { is_private: true }), note("3", "", { text: "<img src=x onerror=alert(1)>" }), note("4", "Call the dentist", { is_pinned: false })],
      reminders: [{ id: "r", note_id: "4", title: "Call the dentist", fired_at: at(-1), times: [] }, { id: "s", note_id: "1", title: "Sourdough", fired_at: null, times: [{ occurrence: at(3000), show: at(3000) }] }] },
    options: { size: "medium", theme: "system", opacity: 90, locked: false, show: "pins", topic: null, capture_keys: "Ctrl+Alt+K", show_keys: "Ctrl+Alt+M", ...options } },
});
async function open(page: Page, start: object, size = { width: 330, height: 400 }) {
  await page.setViewportSize(size);
  await page.route("http://widget.localhost/**", (route) => {
    const file = new URL(route.request().url()).pathname.slice(1) || "index.html";
    return route.fulfill({ body: readFileSync(`dist/${file}`), contentType: file.endsWith("js") ? "text/javascript" : file.endsWith("css") ? "text/css" : file.endsWith("woff2") ? "font/woff2" : "text/html" });
  });
  await page.addInitScript((state) => {
    const calls: unknown[] = [];
    Object.assign(window, { calls, state, __TAURI_INTERNALS__: {
      transformCallback: () => 1,
      invoke: async (name: string, args: { options?: object }) => {
        if (name === "look") return structuredClone((window as never as { state: unknown }).state);
        if (name.startsWith("plugin:")) return 1;
        calls.push([name, args]);
        const s = (window as never as { state: { saved: { options: object } } }).state;
        if (name === "set_options") s.saved.options = args.options!;
      },
    } });
  }, start);
  await page.goto("http://widget.localhost/");
}
const calls = (page: Page) => page.evaluate(() => (window as never as { calls: [string, Record<string, unknown>][] }).calls);
const axe = async (page: Page) => expect((await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze()).violations.map((v) => `${v.id} ${v.nodes[0]?.html} ${v.nodes[0]?.failureSummary}`)).toEqual([]);

for (const theme of ["light", "dark"] as const) {
  test(`every screen passes axe, ${theme}`, async ({ page }) => {
    await open(page, view({}, { theme }));
    await expect(page.getByRole("list", { name: "Notes" })).toBeVisible();
    if (process.env.LOOK) await page.screenshot({ path: `test-results/notes-${theme}.png` });
    await axe(page);
    await page.getByRole("button", { name: "Settings" }).click();
    if (process.env.LOOK) await page.screenshot({ path: `test-results/settings-${theme}.png` });
    await axe(page);
    await open(page, view({ link: "" }, { theme }));
    await expect(page.getByLabel("Code")).toBeVisible();
    if (process.env.LOOK) await page.screenshot({ path: `test-results/setup-${theme}.png` });
    await axe(page);
  });
}
// The pictures on the website's download page. Run with SHOTS=1 after changing the widget.
for (const theme of ["light", "dark"] as const) {
  test(`picture for the website, ${theme}`, async ({ browser }) => {
    test.skip(!process.env.SHOTS, "only on request");
    const page = await browser.newPage({ deviceScaleFactor: 2 });
    await open(page, view({}, { theme }), { width: 330, height: 400 });
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({ path: `../web/public/shots/widget-${theme}.png`, omitBackground: true });
  });
}
test("a private note stays covered until it is pressed, and note text never becomes code", async ({ page }) => {
  await open(page, view());
  await expect(page.getByText("My secret plan")).toHaveCount(0);
  await page.getByRole("button", { name: /Private note/ }).click();
  await expect(page.getByText("My secret plan")).toBeVisible();
  await expect(page.getByText("<img src=x onerror=alert(1)>")).toBeVisible();
  expect(await page.locator("img").count()).toBe(0);
});
test("a reminder is answered, and a thought is saved by keyboard", async ({ page }) => {
  await open(page, view());
  await expect(page.getByText("Reminder: now")).toBeVisible();
  await page.getByRole("button", { name: "In 10 minutes: Call the dentist" }).click();
  await page.getByLabel("Save a thought or a link").fill("Buy flour");
  await page.keyboard.press("Enter");
  await expect(page.getByLabel("Save a thought or a link")).toHaveValue("");
  const [reply, kept] = await calls(page);
  expect(reply).toMatchObject(["answer", { reminder: "r", minutes: 10 }]);
  expect(kept).toMatchObject(["keep", { content: { title: "Buy flour", is_private: false } }]);
});
test("nothing is cut off in the three sizes", async ({ page }) => {
  for (const [width, height] of [[280, 280], [330, 400], [400, 560]] as const) {
    await open(page, view(), { width, height });
    const box = (await page.getByRole("button", { name: "Save" }).boundingBox())!, list = (await page.getByRole("list", { name: "Notes" }).boundingBox())!;
    expect(box.y + box.height).toBeLessThanOrEqual(height);
    expect(list.height, `${width}`).toBeGreaterThan(40);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
    if (process.env.LOOK) await page.screenshot({ path: `test-results/size-${width}.png` });
  }
});
