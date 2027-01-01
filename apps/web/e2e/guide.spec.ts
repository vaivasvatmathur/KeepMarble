import { expect, test } from "@playwright/test";
import { check, fits, newEmail, note, save, signIn } from "./helpers";

test("the tour rings the next thing to press, and never blocks it", async ({ page }) => {
  await signIn(page, newEmail());
  const ring = page.locator("[data-dim]");
  const around = async (target: string) => {
    const [r, t] = [(await ring.boundingBox())!, (await page.locator(target).first().boundingBox())!];
    return r.x <= t.x && r.y <= t.y && r.x + r.width >= t.x + t.width && r.y + r.height >= t.y + t.height;
  };
  await expect(ring).toHaveAttribute("data-dim", "true");
  await expect.poll(() => around("#capture")).toBe(true);
  await expect(page.getByText("Write your first thought here")).toBeVisible();
  // A real click goes through the dimmed page, and the light comes back.
  await save(page, "First thought");
  await expect(page.getByText("Press the pin", { exact: true })).toBeVisible();
  await expect.poll(() => around("[data-tour=pin]")).toBe(true);
  await expect.poll(async () => (await ring.boundingBox())!.y + 40 < page.viewportSize()!.height).toBe(true);
  await page.getByRole("button", { name: "Pin First thought" }).click();
  await expect(note(page, "First thought")).toContainText("Pinned first");
  // The next step is on another page, so it shows the way there.
  await expect(page.getByText("Ask is here")).toBeVisible();
  await page.mouse.click(700, 330);
  await expect(ring).toHaveAttribute("data-dim", "false");
  await page.getByRole("button", { name: "Skip the tour" }).click();
  await expect(ring).toHaveCount(0);
});

test("the tour video plays, jumps to a step, and closes", async ({ page }) => {
  await signIn(page, newEmail());
  await page.getByRole("button", { name: "Watch the video" }).click();
  const film = page.getByRole("dialog"), video = film.locator("video");
  await expect.poll(() => video.evaluate((v: HTMLVideoElement) => v.currentTime)).toBeGreaterThan(0.2);
  const length = await video.evaluate((v: HTMLVideoElement) => v.duration);
  expect(length).toBeGreaterThan(30);
  await film.getByRole("button", { name: /Get a reminder/ }).click();
  await expect.poll(() => video.evaluate((v: HTMLVideoElement) => v.currentTime)).toBeGreaterThan(15);
  await check(page, "film");
  await page.keyboard.press("Escape");
  await expect(film).toHaveCount(0);
  await page.goto("/tour");
  await check(page, "tour page");
  await fits(page, "tour page");
});

test("notes hang on the board, and a binned note falls off it", async ({ page }) => {
  await page.goto("/demo");
  const item = note(page, "Fern care");
  await expect(item).toHaveClass(/paper/);
  await expect(item.locator(".pin")).toHaveCount(1);
  await page.getByRole("button", { name: "Move Fern care to the bin" }).click();
  await expect(page.locator("body > .paper")).toHaveCount(1);
  await expect(item).toHaveCount(0);
  await expect(page.locator("body > .paper")).toHaveCount(0);
});

test("with less motion, nothing falls or slides", async ({ browser }) => {
  const page = await (await browser.newContext({ reducedMotion: "reduce" })).newPage();
  await page.goto("/demo");
  await page.getByRole("button", { name: "Move Fern care to the bin" }).click();
  await expect(note(page, "Fern care")).toHaveCount(0);
  await expect(page.locator("body > .paper")).toHaveCount(0);
  // A short fade is fine. Nothing may change place, and nothing may repeat without end.
  const moving = await page.evaluate(() => document.getAnimations().filter((a) => {
    const effect = a.effect as KeyframeEffect, { duration, iterations } = effect.getComputedTiming();
    return iterations === Infinity || (Number(duration) > 1 && effect.getKeyframes().some((k) => ["translate", "rotate", "scale", "transform", "inset", "top", "left"].some((p) => p in k)));
  }).length);
  expect(moving).toBe(0);
});

test("on a phone, the tour card stays bright and the ring finds the menu at the bottom", async ({ browser }) => {
  const page = await (await browser.newContext({ viewport: { width: 390, height: 844 } })).newPage();
  await signIn(page, newEmail());
  await expect(page.locator("[data-dim]")).toBeVisible();
  const above = await page.evaluate(() => {
    const card = getComputedStyle(document.querySelector(".tour")!), ring = getComputedStyle(document.querySelector(".spot")!);
    return card.position !== "static" && Number(card.zIndex) > Number(ring.zIndex);
  });
  expect(above).toBe(true);
  await save(page, "First thought");
  await page.getByRole("button", { name: "Pin First thought" }).click();
  await expect(page.getByText("Ask is here")).toBeVisible();
  expect((await page.locator("[data-dim]").boundingBox())!.y).toBeGreaterThan(700);
});
