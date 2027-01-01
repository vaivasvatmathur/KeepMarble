import { expect, test } from "@playwright/test";
import { check, newEmail, save, signIn, synced } from "./helpers";

test("while an answer or a search is on its way, a marble rolls and words say what it waits for", async ({ page }) => {
  await signIn(page, newEmail());
  await save(page, "Lemon cake for Sunday");
  await synced(page);
  let go = () => {};
  const held = new Promise<void>((done) => { go = done; });
  await page.route("**/functions/v1/embed", async (route) => { await held; await route.continue(); });
  await page.route("**/api/ask", async (route) => { await held; await route.continue(); });
  // Notes close in meaning may still arrive, so it does not say that there are none.
  await page.getByLabel("Search notes").fill("citrus dessert");
  await expect(page.getByText("Looking for notes that mean the same…")).toBeVisible();
  await expect(page.getByText("No notes match")).toHaveCount(0);
  await page.goto("/app/ask");
  await page.getByLabel("Ask your notes").fill("lemon");
  await page.keyboard.press("Enter");
  const waiting = page.locator(".loader").filter({ hasText: "Looking in your notes…" });
  await expect(waiting).toBeVisible();
  expect(await waiting.locator(".roller").evaluate((el) => el.getAnimations().length)).toBe(1);
  await check(page, "waiting for an answer");
  go();
  await expect(waiting).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Lemon cake for Sunday" }).first()).toBeVisible();
});

test("with less motion, the marble rests at the bottom of its bowl", async ({ browser }) => {
  const page = await (await browser.newContext({ reducedMotion: "reduce" })).newPage();
  await page.route("**/auth/v1/otp**", () => undefined);
  await page.goto("/sign-in");
  await page.getByLabel("Email").fill(newEmail());
  await page.getByRole("button", { name: "Email me a sign-in link" }).click();
  await expect(page.getByRole("button", { name: "Sending…" })).toBeDisabled();
  await expect.poll(() => page.locator(".spin .roller-marble").evaluate((el) => [getComputedStyle(el).rotate, el.getAnimations().length])).toEqual(["none", 0]);
});

test("the name at the foot is drawn as glass, or stays as plain letters", async ({ browser }) => {
  const page = await browser.newPage();
  await page.goto("/privacy");
  await expect(page.locator(".wordmark canvas")).toHaveAttribute("data-drawn", "true");
  const plain = await (await browser.newContext()).newPage();
  await plain.addInitScript(() => { HTMLCanvasElement.prototype.getContext = () => null; });
  await plain.goto("/privacy");
  await plain.locator(".wordmark").scrollIntoViewIfNeeded();
  await expect(plain.locator(".wordmark span")).toBeVisible();
  const [word, box] = await plain.evaluate(() => { const r = document.createRange(); r.selectNodeContents(document.querySelector(".wordmark span")!); return [r.getBoundingClientRect().width, document.querySelector(".wordmark")!.clientWidth]; });
  expect(word! / box!).toBeGreaterThan(0.8);
  expect(word! / box!).toBeLessThanOrEqual(1);
});
