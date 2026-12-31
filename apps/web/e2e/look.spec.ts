import { test } from "@playwright/test";
import { newEmail, save, signIn, synced } from "./helpers";

// Pictures for a person to look at. Run with LOOK=1.
test.skip(!process.env.LOOK, "only on request");
test("pictures", async ({ page }) => {
  await signIn(page, newEmail());
  await save(page, "Rye bread\n500 g flour, 350 g water, 10 g salt. Rest overnight.");
  await save(page, "https://example.com/");
  await save(page, "Call the bike shop about the back brake");
  await page.getByRole("button", { name: "Pin Rye bread" }).click();
  await page.getByRole("button", { name: "Make Call the bike shop about the back brake private" }).click();
  await synced(page);
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.screenshot({ path: "test-results/look/laptop.png" });
  await page.emulateMedia({ colorScheme: "dark" });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({ path: "test-results/look/phone-dark.png" });
});
