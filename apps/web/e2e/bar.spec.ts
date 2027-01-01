import { expect, test } from "@playwright/test";
import { check, fits, keyboard, newEmail, note, save, signIn } from "./helpers";

test("a pasted link is recognised at once, without a request, and gets its own place", async ({ page, context }) => {
  await page.goto("/demo");
  const box = page.getByLabel("Save a thought or a link"), notes = page.getByRole("list", { name: "Notes" }).getByRole("listitem");
  await expect(notes).toHaveCount(22);
  await context.setOffline(true);
  await box.fill("https://github.com/ada/engine/issues/12");
  const card = page.locator(".link-card");
  await expect(card).toContainText("GitHub · Issue 12");
  await expect(card).toContainText("ada/engine");
  await box.fill("https://github.com.evil.test/ada/engine");
  await expect(card).toContainText("github.com.evil.test · Link");
  await box.fill("call ada about https://github.com/ada/engine");
  await expect(card).toHaveCount(0);
  await save(page, "https://github.com/ada/engine/issues/12");
  await expect(card).toHaveCount(0);
  await expect(note(page, "Issue 12 · ada/engine")).toContainText("GitHub");
  const filters = page.getByRole("list", { name: "Filters" });
  await filters.getByRole("button", { name: "GitHub 1" }).click();
  await expect(notes).toHaveCount(1);
  await expect(filters.getByRole("button", { name: "GitHub 1" })).toHaveAttribute("aria-pressed", "true");
  await filters.getByRole("button", { name: "Reddit 0" }).click();
  await expect(page.getByText("Nothing under Reddit yet.")).toBeVisible();
  await filters.getByRole("button", { name: "Everything 23" }).click();
  await expect(notes).toHaveCount(23);
});

test("the filter bar can be changed by keyboard, is kept, and can go back to the usual one", async ({ page }) => {
  await page.goto("/demo");
  const filters = page.getByRole("list", { name: "Filters" }), tabTo = keyboard(page);
  await expect(filters.getByRole("button", { name: "Everything 22" })).toBeVisible();
  await filters.getByRole("button", { name: "Edit bar" }).focus();
  await page.keyboard.press("Enter");
  const dialog = page.getByRole("dialog", { name: "Your filter bar" });
  await check(page, "filter bar dialog");
  await dialog.getByLabel("Make your own").fill("rye");
  await page.keyboard.press("Enter");
  await expect(dialog.getByRole("status")).toHaveText("rye added");
  await dialog.getByLabel("Make your own").fill("nytimes.com");
  await page.keyboard.press("Enter");
  await expect(dialog.getByRole("status")).toHaveText("The New York Times added");
  await dialog.getByRole("button", { name: "Move rye earlier" }).click();
  await dialog.getByRole("button", { name: "Take Pinned off the bar" }).click();
  await tabTo("Done", "button");
  await page.keyboard.press("Enter");
  await expect(dialog).toHaveCount(0);
  // The usual bar must not show first, not even for one frame.
  await page.addInitScript(() => {
    const look = () => {
      const pinned = [...document.querySelectorAll(".filters-row button")].find((b) => b.textContent?.startsWith("Pinned"));
      if (pinned?.checkVisibility({ visibilityProperty: true })) document.documentElement.dataset.flashed = "yes";
      requestAnimationFrame(look);
    };
    look();
  });
  await page.reload();
  await expect(filters.getByRole("button", { name: "rye 1" })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.dataset.flashed)).toBeUndefined();
  const names = await filters.getByRole("button").allTextContents();
  expect(names.slice(-4)).toEqual(["rye 1", "Checklists 0", "The New York Times 0", "Edit bar"]);
  await filters.getByRole("button", { name: "rye 1" }).click();
  await expect(page.getByRole("list", { name: "Notes" }).getByRole("listitem")).toHaveCount(1);
  await fits(page, "demo with a longer bar");
  await filters.getByRole("button", { name: "Edit bar" }).click();
  await page.getByRole("button", { name: "Use the usual bar" }).click();
  await page.getByRole("button", { name: "Done" }).click();
  await expect(filters.getByRole("button", { name: /^Pinned/ })).toBeVisible();
  // The chosen filter left the bar, so it must not go on hiding notes.
  await expect(page.getByRole("list", { name: "Notes" }).getByRole("listitem")).toHaveCount(22);
});

test("a press lights up the button once, and leaves nothing behind", async ({ page }) => {
  await page.goto("/demo");
  const all = page.getByRole("list", { name: "Filters" }).getByRole("button", { name: /^Links/ });
  await expect(all).toBeVisible();
  await all.click();
  await expect(page.locator("[data-pressed]")).toHaveCount(0);
  await page.evaluate(() => {
    new MutationObserver((m) => { document.title = `pressed ${(m[0]!.target as Element).textContent}`; }).observe(document.body, { subtree: true, attributeFilter: ["data-pressed"] });
  });
  await all.click();
  await expect(page).toHaveTitle(/^pressed Links/);
  await expect(page.locator("[data-pressed]")).toHaveCount(0);
});

test("the menu floats at the top, is a dock on a phone, and never covers what has focus", async ({ page }) => {
  await signIn(page, newEmail());
  for (const text of ["One", "Two", "Three", "Four", "Five", "Six"]) await save(page, text);
  await page.getByRole("button", { name: "Skip the tour" }).click();
  const nav = page.getByRole("navigation", { name: "Main" });
  await nav.getByRole("link", { name: "Today" }).click();
  await expect(nav.getByRole("link", { name: "Today" })).toHaveAttribute("aria-current", "page");
  await nav.getByRole("link", { name: "Tray" }).click();
  await expect(note(page, "Six")).toBeVisible();
  for (const [width, height] of [[1280, 620], [390, 700]] as const) {
    await page.setViewportSize({ width, height });
    const box = (await nav.boundingBox())!;
    if (width > 768) expect(box.y).toBeLessThan(60);
    else expect(box.y + box.height).toBeGreaterThan(height - 30);
    for (const name of ["Move One to the bin", "Pin Six", "Move Three to the bin", "Search notes"]) {
      const target = name === "Search notes" ? page.getByRole("searchbox") : page.getByRole("button", { name });
      await target.focus();
      await expect.poll(() => target.evaluate((el) => {
        const r = el.getBoundingClientRect(), top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
        return Boolean(top && el.contains(top));
      }), `${name} at ${width}px`).toBe(true);
    }
  }
});
