import { expect, test } from "@playwright/test";
import { check, fits, keyboard, newEmail, note, save, signIn, synced } from "./helpers";

test("signed-out visitors are sent to sign in", async ({ page }) => {
  await page.goto("/app");
  await expect(page).toHaveURL(/\/sign-in$/);
});

test("pin, make private, search and restore", async ({ page }) => {
  await signIn(page, newEmail());
  await save(page, "First\napples");
  await save(page, "Second\npears");
  await page.getByRole("button", { name: "Pin First" }).click();
  await expect(page.getByRole("list", { name: "Notes" }).getByRole("listitem").first()).toContainText("First");
  await page.getByRole("button", { name: "Make Second private" }).click();
  await expect(note(page, "Second")).toContainText("Private");
  await page.getByRole("searchbox").fill("pears");
  await expect(note(page, "Second")).toBeVisible();
  await expect(note(page, "First")).toHaveCount(0);
  await page.getByRole("searchbox").fill("");
  await page.getByRole("button", { name: "Move First to the bin" }).click();
  await page.getByRole("button", { name: "Open the bin" }).click();
  await page.getByRole("button", { name: "Restore First" }).click();
  await page.getByRole("button", { name: "Back to the tray" }).click();
  await expect(note(page, "First")).toContainText("Pinned");
});

test("keyboard alone: save, open, write a checklist, go back", async ({ page }) => {
  await signIn(page, newEmail());
  const tabTo = keyboard(page);
  await tabTo("Save a thought or a link", "textbox");
  await page.keyboard.type("Packing");
  await page.keyboard.press("Control+Enter");
  await expect(note(page, "Packing")).toBeVisible();
  await tabTo("Packing", "link");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("button", { name: "Checklist", exact: true })).toBeVisible();
  await tabTo("Checklist", "button");
  await page.keyboard.press("Enter");
  await page.keyboard.type("Passport");
  await expect(page.getByRole("checkbox")).toHaveCount(1);
  await page.waitForTimeout(700);
  await page.goto("/app");
  await expect(note(page, "Packing")).toContainText("Passport");
});

test("letters typed straight after a formatting button all arrive, even on a slow device", async ({ page }) => {
  await signIn(page, newEmail());
  await save(page, "Packing");
  await page.getByRole("link", { name: "Packing", exact: true }).click();
  await expect(page.getByRole("button", { name: "Checklist", exact: true })).toBeVisible();
  // As if every frame took this long.
  await page.evaluate(() => { window.requestAnimationFrame = (then) => window.setTimeout(() => then(performance.now()), 400); });
  await page.getByRole("button", { name: "Checklist", exact: true }).focus();
  await page.keyboard.press("Enter");
  await page.keyboard.type("Passport");
  await expect(page.getByRole("textbox", { name: "Note text" })).toContainText("Passport");
  await expect(page.getByRole("checkbox")).toHaveCount(1);
});

test("the capture API repeats safely and refuses other sites", async ({ page }) => {
  await signIn(page, newEmail());
  const data = { idempotencyKey: crypto.randomUUID(), text: "From the API" };
  const origin = { origin: "http://localhost:3000" };
  const first = await page.request.post("/api/capture", { data, headers: origin });
  const second = await page.request.post("/api/capture", { data, headers: origin });
  expect([first.status(), second.status()]).toEqual([201, 200]);
  expect((await second.json()).note.id).toBe((await first.json()).note.id);
  const other = await page.request.post("/api/capture", { data, headers: { origin: "https://evil.test" } });
  expect(other.status()).toBe(403);
});

test("a saved link to a private address is kept but not visited", async ({ page }) => {
  await signIn(page, newEmail());
  const reply = page.waitForResponse("**/api/enrich");
  await save(page, "http://169.254.169.254/latest/meta-data/");
  expect(await (await reply).json()).toEqual({ status: "unreadable", reason: "blocked_address" });
  await expect(note(page, "http://169.254.169.254/latest/meta-data/")).toBeVisible();
});

for (const colorScheme of ["light", "dark"] as const) {
  for (const paths of [["/", "/sign-in", "/privacy"], ["/download", "/demo", "/demo/note?id=sample-bread"]]) test(`public pages pass axe and fit, ${colorScheme}, from ${paths[0]}`, async ({ page }) => {
    await page.emulateMedia({ colorScheme });
    for (const path of paths) {
      await page.goto(path);
      if (!["/sign-in", "/privacy", "/download"].includes(path)) await expect(page.locator("canvas, .tiptap").first()).toBeVisible();
      await check(page, path);
      await fits(page, path);
    }
  });

  test(`the tray, Ask and the command box pass axe and fit, ${colorScheme}`, async ({ page }) => {
    await page.emulateMedia({ colorScheme });
    await signIn(page, newEmail());
    await save(page, `Averylongwordwithoutanyspaces${"x".repeat(80)}`);
    // After the first note the tour scrolls once to its pin. Writing the next note scrolls back, so this is the moment to look.
    await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(0);
    await save(page, "Short\nbody");
    await synced(page);
    // Checked from the top, where nothing is under the menu.
    await page.evaluate(() => scrollTo({ top: 0, behavior: "instant" }));
    await check(page, "tray");
    await fits(page, "tray");
    // 200% text size
    await page.addStyleTag({ content: "html { font-size: 200% }" });
    await fits(page, "tray at 200% text");
    await page.goto("/app/ask");
    await page.getByLabel("Ask your notes").fill("short");
    await page.getByRole("button", { name: "Ask", exact: true }).click();
    await expect(page.getByRole("link", { name: "Short", exact: true })).toBeVisible();
    await check(page, "ask");
    await fits(page, "ask");
    await page.keyboard.press("Control+k");
    await expect(page.getByRole("dialog")).toBeVisible();
    await check(page, "palette");
  });
  // Two tests, so a slow machine has time for every check.
  test(`settings and a note pass axe and fit, ${colorScheme}`, async ({ page }) => {
    await page.emulateMedia({ colorScheme });
    await signIn(page, newEmail());
    await save(page, "Short\nbody");
    await synced(page);
    await page.goto("/app/settings");
    await expect(page.getByRole("heading", { name: "Settings" })).toBeVisible();
    await check(page, "settings");
    await fits(page, "settings");
    await page.goto("/app");
    await page.getByRole("link", { name: "Short" }).click();
    await expect(page.getByRole("textbox", { name: "Note text" })).toBeVisible();
    await check(page, "note");
    await fits(page, "note");
  });
}

test("the landing page shows the real screenshot in both themes", async ({ page }) => {
  for (const colorScheme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme });
    await page.goto("/");
    const shot = page.getByRole("img", { name: /The sample tray/ });
    await shot.scrollIntoViewIfNeeded();
    await expect.poll(() => shot.evaluate((el: HTMLImageElement) => el.naturalWidth)).toBeGreaterThan(300);
    expect(await shot.evaluate((el: HTMLImageElement) => el.currentSrc)).toContain(`tray-${colorScheme}`);
  }
});

test("topic filters narrow the notes and the marbles", async ({ page }) => {
  await page.goto("/demo");
  await page.getByRole("list", { name: "Topics" }).getByRole("button", { name: /^Music/ }).click();
  await expect(page.getByRole("list", { name: "Notes" }).getByRole("listitem")).toHaveCount(2);
  await page.getByRole("button", { name: "All", exact: true }).click();
  await expect(page.getByRole("list", { name: "Notes" }).getByRole("listitem")).toHaveCount(22);
});
