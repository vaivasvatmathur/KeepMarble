import AxeBuilder from "@axe-core/playwright";
import { expect, type Browser, type Page } from "@playwright/test";

const MAIL = "http://127.0.0.1:54324/api/v1";
export const newEmail = () => `t-${crypto.randomUUID()}@example.test`;

/** The auth server allows one email a second to each address (max_frequency in config.jsonc). */
const COOLDOWN_MS = 1200;
const lastSent = new Map<string, number>();

export async function signIn(page: Page, email: string, welcome?: () => Promise<void>): Promise<void> {
  await page.waitForTimeout(Math.max(0, (lastSent.get(email) ?? 0) + COOLDOWN_MS - Date.now()));
  const since = Date.now() - 1000;
  await page.goto("/sign-in");
  await page.getByLabel("Email").fill(email);
  await page.getByRole("button", { name: "Email me a sign-in link" }).click();
  await expect(page.getByText("Check your email")).toBeVisible();
  lastSent.set(email, Date.now());
  let link = "";
  await expect(async () => {
    const found = await (await fetch(`${MAIL}/search?query=${encodeURIComponent(`to:${email}`)}`)).json();
    const newest = found.messages.find((m: { Created: string }) => Date.parse(m.Created) >= since);
    expect(newest).toBeTruthy();
    const mail = await (await fetch(`${MAIL}/message/${newest.ID}`)).json();
    link = /href="([^"]+)"/.exec(mail.HTML)![1]!.replaceAll("&amp;", "&");
  }).toPass({ timeout: 10_000 });
  await page.goto(link);
  // A new person is welcomed first; someone who came back goes straight in.
  const skip = page.getByRole("button", { name: "Skip for now" }), home = page.getByRole("heading", { level: 1, name: /^(Good|Still up)/ });
  await expect(skip.or(home)).toBeVisible();
  if (await skip.isVisible()) await (welcome ? welcome() : skip.click());
  await expect(home).toBeVisible();
}

/** A separate browser profile, signed in as the same person. */
export async function device(browser: Browser, email: string): Promise<Page> {
  const page = await (await browser.newContext()).newPage();
  await signIn(page, email);
  return page;
}

export async function save(page: Page, text: string): Promise<void> {
  await page.getByLabel("Save a thought or a link").fill(text);
  await page.getByRole("button", { name: "Save note" }).click();
  // The box clears once the note is stored on this device.
  await expect(page.getByLabel("Save a thought or a link")).toHaveValue("");
}
/** Nothing waits on this device, and the page says so. */
export async function synced(page: Page): Promise<void> {
  await expect.poll(() => page.evaluate(async () => {
    const name = (await indexedDB.databases()).map((d) => d.name!).find((n) => /^keepmarble-.{36}$/.test(n));
    if (!name) return -1;
    const done = <T>(r: IDBRequest<T>) => new Promise<T>((ok, fail) => { r.onsuccess = () => ok(r.result); r.onerror = () => fail(r.error); });
    const db = await done(indexedDB.open(name));
    const [outbox, calls] = await Promise.all(["outbox", "calls"].map((s) => done(db.transaction(s).objectStore(s).count())));
    db.close();
    return outbox! + calls!;
  })).toBe(0);
  await expect(page.getByText("All changes saved")).toBeVisible();
}
/** Coming back to a tab starts a sync, so tests need not wait for the timer. */
export const refocus = (page: Page) => page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
export const note = (page: Page, name: string) => page.getByRole("listitem").filter({ has: page.getByRole("link", { name, exact: true }) });

/** Moves with Tab only, as a person would, until the control has focus. */
export const keyboard = (page: Page) => async (name: string, role: "textbox" | "button" | "link") => {
  const target = page.getByRole(role, { name, exact: true });
  for (let i = 0; i < 60; i++) {
    if (await target.evaluate((el) => el === document.activeElement, undefined, { timeout: 500 }).catch(() => false)) return;
    await page.keyboard.press("Tab");
  }
  throw new Error(`Tab never reached ${name}`);
};

export async function check(page: Page, label: string) {
  // Colours are measured once notes have arrived, not while they fade in. What follows the scrollbar has no end to wait for.
  await page.evaluate(() => Promise.all(document.getAnimations().filter((a) => a.timeline instanceof DocumentTimeline && a.effect?.getComputedTiming().iterations !== Infinity).map((a) => a.finished.catch(() => undefined))));
  const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze();
  expect(violations.map((v) => `${label}: ${v.id} ${v.nodes[0]?.html} ${v.nodes[0]?.failureSummary}`)).toEqual([]);
}
const widths = [360, 768, 1024, 1440];
export async function fits(page: Page, label: string) {
  for (const width of widths) {
    await page.setViewportSize({ width, height: 800 });
    const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(over, `${label} at ${width}px`).toBeLessThanOrEqual(0);
  }
}
