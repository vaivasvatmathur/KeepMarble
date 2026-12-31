import { expect, test } from "@playwright/test";
import { newEmail, save, signIn } from "./helpers";

// Pictures for a person to look at. Run with LOOK=1.
test.skip(!process.env.LOOK, "only on request");
const shots = [
  ["landing-light", "/", 1280, 800, "light"], ["landing-dark-phone", "/", 390, 844, "dark"],
  ["sign-in", "/sign-in", 1280, 800, "light"], ["demo-light", "/demo", 1440, 900, "light"], ["demo-dark", "/demo", 1024, 900, "dark"],
] as const;
for (const [name, path, width, height, colorScheme] of shots) {
  test(name, async ({ page }) => {
    page.on("console", (m) => m.type() !== "info" && console.log(name, m.type(), m.text().slice(0, 600)));
    await page.emulateMedia({ colorScheme });
    await page.setViewportSize({ width, height });
    await page.goto(path);
    await expect(page.locator("canvas")).toHaveAttribute("data-ready", /webgl|canvas/);
    if (path === "/demo") await page.locator("canvas").scrollIntoViewIfNeeded();
    await page.waitForTimeout(900);
    await page.screenshot({ path: `test-results/look/${name}.png` });
    if (path === "/") await page.screenshot({ path: `test-results/look/${name}-full.png`, fullPage: true });
    if (name === "demo-light") await page.locator("canvas").screenshot({ path: "test-results/look/close.png" });
  });
}

test("signed in: tour, palette, answer, and a full tray", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 860 });
  await signIn(page, newEmail());
  for (const text of ["Call the bank", "Paint colours for the hall", "Book the dentist"]) await save(page, text);
  await expect(page.locator("canvas")).toHaveAttribute("data-ready", /./);
  await page.waitForTimeout(1500);
  await page.screenshot({ path: "test-results/look/app-tour.png" });
  await page.keyboard.press("Control+k");
  await page.keyboard.type("b");
  await page.screenshot({ path: "test-results/look/app-palette.png" });
  await page.goto("/demo");
  await page.setViewportSize({ width: 1440, height: 900 });
  await expect(page.locator("canvas")).toHaveAttribute("data-ready", /./);
  await page.getByRole("button", { name: "What could I give Asha?" }).click();
  await page.waitForTimeout(3000);
  await page.screenshot({ path: "test-results/look/demo-answer.png" });
});

for (const colorScheme of ["light", "dark"] as const) {
  test(`landing page picture, ${colorScheme}`, async ({ browser }) => {
    const page = await browser.newPage({ colorScheme, viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
    await page.goto("/demo");
    await expect(page.locator("canvas")).toHaveAttribute("data-ready", /./);
    await page.getByRole("button", { name: "What could I give Asha?" }).click();
    await page.waitForTimeout(3500);
    await page.screenshot({ path: `public/shots/tray-${colorScheme}.jpg`, type: "jpeg", quality: 88 });
  });
}
