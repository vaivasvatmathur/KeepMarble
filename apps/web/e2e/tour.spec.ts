import { expect, test } from "@playwright/test";
import { device, keyboard, newEmail, note, save, signIn, synced } from "./helpers";

test("the tour, by keyboard alone", async ({ page }) => {
  await signIn(page, newEmail());
  const tour = page.getByRole("region", { name: "Tour" });
  const tabTo = keyboard(page);
  await expect(tour).toContainText("Step 1 of 5");
  await tabTo("Go to the box", "button");
  await page.keyboard.press("Enter");
  await expect(page.getByLabel("Save a thought or a link")).toBeFocused();
  await page.keyboard.type("Lemon cake");
  await page.keyboard.press("Control+Enter");

  await expect(tour).toContainText("Step 2 of 5");
  await tabTo("Go to a pin", "button");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("button", { name: "Pin Lemon cake" })).toBeFocused();
  await page.keyboard.press("Enter");

  await expect(tour).toContainText("Step 3 of 5");
  await tabTo("Go to Ask", "button");
  await page.keyboard.press("Enter");
  await expect(page.getByLabel("Ask your notes")).toBeFocused();
  await page.keyboard.type("lemon");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("link", { name: "Lemon cake", exact: true })).toBeVisible();

  await expect(tour).toContainText("Step 4 of 5");
  await tabTo("Go to a clock", "button");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("button", { name: "Set a reminder for Lemon cake" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByLabel("When? Say it your way")).toBeFocused();
  await page.keyboard.type("tomorrow at 8");
  await expect(page.getByRole("dialog").getByText(/08:00 \(.+ Time\)/)).toBeVisible();
  await tabTo("Save reminder", "button");
  await page.keyboard.press("Enter");

  await expect(tour).toContainText("Step 5 of 5");
  await tabTo("Go to a note", "button");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("button", { name: "Set a deletion rule" })).toBeFocused();
  await page.keyboard.press("Enter");
  await tabTo("Save rule", "button");
  await page.keyboard.press("Enter");

  await expect(tour).toContainText("That is the tour");
  await tabTo("Close", "button");
  await page.keyboard.press("Enter");
  await expect(tour).toHaveCount(0);
  await page.reload();
  await expect(page.getByRole("button", { name: /^Goes on/ })).toBeVisible();
  await expect(tour).toHaveCount(0);
});

test("the tour does not trap focus, can be skipped, resumed and replayed", async ({ browser }) => {
  const email = newEmail();
  const page = await device(browser, email);
  const tour = page.getByRole("region", { name: "Tour" });
  await expect(tour).toContainText("Step 1 of 5");
  await keyboard(page)("Save note", "button");
  await save(page, "One");
  await expect(tour).toContainText("Step 2 of 5");
  await synced(page);
  await page.reload();
  await expect(tour).toContainText("Step 2 of 5");
  const other = await device(browser, email);
  await expect(other.getByRole("region", { name: "Tour" })).toContainText("Step 2 of 5");
  await tour.getByRole("button", { name: "Skip the tour" }).click();
  await expect(tour).toHaveCount(0);
  await page.goto("/app/settings");
  await page.getByRole("button", { name: "Start the tour" }).click();
  await expect(tour).toContainText("Step 1 of 5");
});

test("the command palette, by keyboard", async ({ page }) => {
  await signIn(page, newEmail());
  await save(page, "Quarterly plan");
  await expect(note(page, "Quarterly plan")).toBeVisible();
  await page.keyboard.press("Control+k");
  await page.keyboard.type("quarter");
  await expect(page.getByRole("option")).toHaveCount(1);
  await page.keyboard.press("Enter");
  await expect(page.getByLabel("Title", { exact: true })).toHaveValue("Quarterly plan");
  await page.keyboard.press("Control+k");
  // Today, then Ask, come after the tray.
  for (let i = 0; i < 3; i++) await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/app\/ask$/);
  await page.keyboard.press("Control+k");
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
});
