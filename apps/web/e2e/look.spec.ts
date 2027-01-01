import { execFileSync } from "node:child_process";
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
    await expect(page.locator(".stage canvas")).toHaveAttribute("data-ready", /webgl|canvas/);
    if (path === "/demo") await page.locator(".stage canvas").scrollIntoViewIfNeeded();
    await page.waitForTimeout(900);
    await page.screenshot({ path: `test-results/look/${name}.png` });
    if (path === "/") await page.screenshot({ path: `test-results/look/${name}-full.png`, fullPage: true });
    if (name === "demo-light") await page.locator(".stage canvas").screenshot({ path: "test-results/look/close.png" });
  });
}

test("signed in: tour, palette, answer, and a full tray", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 860 });
  await signIn(page, newEmail());
  for (const text of ["Call the bank", "Paint colours for the hall", "Book the dentist"]) await save(page, text);
  await expect(page.locator(".stage canvas")).toHaveAttribute("data-ready", /./);
  await page.waitForTimeout(1500);
  await page.screenshot({ path: "test-results/look/app-tour.png" });
  await page.keyboard.press("Control+k");
  await page.keyboard.type("b");
  await page.screenshot({ path: "test-results/look/app-palette.png" });
  await page.goto("/demo");
  await page.setViewportSize({ width: 1440, height: 900 });
  await expect(page.locator(".stage canvas")).toHaveAttribute("data-ready", /./);
  await page.getByRole("button", { name: "What could I give Asha?" }).click();
  await page.waitForTimeout(3000);
  await page.screenshot({ path: "test-results/look/demo-answer.png" });
});

test("reminders: dialogs, inbox and settings", async ({ page }) => {
  const email = newEmail();
  await page.setViewportSize({ width: 1100, height: 900 });
  await signIn(page, email);
  await save(page, "Book the dentist");
  await expect(page.getByText("All changes saved")).toBeVisible();
  const look = (name: string) => page.screenshot({ path: `test-results/look/${name}.png` });
  await page.getByRole("button", { name: "Set a reminder for Book the dentist" }).click();
  await page.getByLabel("When? Say it your way").fill("every weekday at 8:30");
  await page.waitForTimeout(700);
  await look("remind");
  await page.getByRole("button", { name: "Save reminder" }).click();
  await page.getByRole("link", { name: "Book the dentist" }).click();
  await page.getByRole("button", { name: "Set a deletion rule" }).click();
  await page.waitForTimeout(500);
  await look("expiry");
  await page.getByRole("button", { name: "Save rule" }).click();
  await expect(page.getByText("All changes saved")).toBeVisible();
  await page.waitForTimeout(1500);
  execFileSync("docker", ["exec", "supabase_db_keepmarble", "psql", "-U", "postgres", "-c",
    `with me as (select id from auth.users where email = '${email}'), r as (update public.reminders set fired_at = now() where owner_id in (select id from me))
      update public.expiry_rules set warned_at = now() where owner_id in (select id from me)`]);
  await page.goto("/app/today");
  await page.waitForTimeout(800);
  await look("waiting");
  await page.setViewportSize({ width: 390, height: 844 });
  await look("waiting-phone");
  await page.goto("/app/settings");
  await page.getByRole("checkbox", { name: /^Quiet hours/ }).check();
  await page.waitForTimeout(500);
  await page.screenshot({ path: "test-results/look/settings-phone.png", fullPage: true });
});

for (const colorScheme of ["light", "dark"] as const) {
  test(`landing page picture, ${colorScheme}`, async ({ browser }) => {
    const page = await browser.newPage({ colorScheme, viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
    await page.goto("/demo");
    await expect(page.locator(".stage canvas")).toHaveAttribute("data-ready", /./);
    await page.getByRole("button", { name: "What could I give Asha?" }).click();
    await page.waitForTimeout(3500);
    await page.screenshot({ path: `public/shots/tray-${colorScheme}.jpg`, type: "jpeg", quality: 88 });
  });
}
