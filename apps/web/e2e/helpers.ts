import { expect, type Browser, type Page } from "@playwright/test";

const MAIL = "http://127.0.0.1:54324/api/v1";
export const newEmail = () => `t-${crypto.randomUUID()}@example.test`;

export async function signIn(page: Page, email: string): Promise<void> {
  const since = Date.now() - 1000;
  await page.goto("/sign-in");
  await page.getByLabel("Email").fill(email);
  await page.getByRole("button", { name: "Email me a sign-in link" }).click();
  await expect(page.getByText("Check your email")).toBeVisible();
  let link = "";
  await expect(async () => {
    const found = await (await fetch(`${MAIL}/search?query=${encodeURIComponent(`to:${email}`)}`)).json();
    const newest = found.messages.find((m: { Created: string }) => Date.parse(m.Created) >= since);
    expect(newest).toBeTruthy();
    const mail = await (await fetch(`${MAIL}/message/${newest.ID}`)).json();
    link = /href="([^"]+)"/.exec(mail.HTML)![1]!.replaceAll("&amp;", "&");
  }).toPass({ timeout: 10_000 });
  await page.goto(link);
  await expect(page.getByRole("heading", { name: "Tray" })).toBeVisible();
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
}
export const synced = (page: Page) => expect(page.getByText("All changes saved")).toBeVisible();
/** Coming back to a tab starts a sync, so tests need not wait for the timer. */
export const refocus = (page: Page) => page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
export const note = (page: Page, name: string) => page.getByRole("listitem").filter({ has: page.getByRole("link", { name, exact: true }) });
