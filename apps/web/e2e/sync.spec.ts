import { expect, test } from "@playwright/test";
import { device, newEmail, note, refocus, save, synced } from "./helpers";

test("a note saved offline reaches a second browser after reconnecting", async ({ browser }) => {
  const email = newEmail();
  const one = await device(browser, email);
  const two = await device(browser, email);
  await one.context().setOffline(true);
  await save(one, "Rye bread\nflour and water");
  await expect(note(one, "Rye bread")).toBeVisible();
  await expect(one.getByText("Offline. Changes are kept on this device.")).toBeVisible();
  await refocus(two);
  await synced(two);
  await expect(note(two, "Rye bread")).toHaveCount(0);
  await one.context().setOffline(false);
  await synced(one);
  await expect(async () => {
    await refocus(two);
    await expect(note(two, "Rye bread")).toBeVisible({ timeout: 1000 });
  }).toPass();
});

test("the app opens and edits with no connection", async ({ browser }) => {
  const page = await device(browser, newEmail());
  await save(page, "Kept here");
  await synced(page);
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => undefined));
  await page.context().setOffline(true);
  await page.goto("/app");
  await expect(note(page, "Kept here")).toBeVisible();
  await page.getByRole("link", { name: "Kept here" }).click();
  await page.getByRole("textbox", { name: "Note text" }).fill("typed offline");
  await page.waitForTimeout(700);
  await page.reload();
  await expect(page.getByRole("textbox", { name: "Note text" })).toHaveText("typed offline");
});

test("two edits at once: the later one shows, and the other can be brought back", async ({ browser }) => {
  const email = newEmail();
  const one = await device(browser, email);
  await save(one, "Plan");
  await synced(one);
  const two = await device(browser, email);
  await two.getByRole("link", { name: "Plan" }).click();
  await one.getByRole("link", { name: "Plan" }).click();
  await expect(two.getByLabel("Title", { exact: true })).toHaveValue("Plan");
  await two.context().setOffline(true);
  await one.context().setOffline(true);
  await two.getByLabel("Title", { exact: true }).fill("Plan from two");
  await two.waitForTimeout(700);
  await one.getByLabel("Title", { exact: true }).fill("Plan from one");
  await one.waitForTimeout(700);
  await one.context().setOffline(false);
  await synced(one);
  await two.context().setOffline(false);
  await expect(two.getByText("was changed in two places")).toBeVisible();
  await expect(two.getByLabel("Title", { exact: true })).toHaveValue("Plan from one");
  await two.getByText("Plan from two, edited").click();
  await two.getByRole("button", { name: "Use this version" }).click();
  await expect(two.getByLabel("Title", { exact: true })).toHaveValue("Plan from two");
});

test("deleting for good removes the note from every browser", async ({ browser }) => {
  const email = newEmail();
  const one = await device(browser, email);
  await save(one, "Old secret");
  await synced(one);
  const two = await device(browser, email);
  await expect(note(two, "Old secret")).toBeVisible();
  await one.getByRole("button", { name: "Move Old secret to the bin" }).click();
  await one.getByRole("button", { name: "Open the bin" }).click();
  await one.getByRole("button", { name: "Delete Old secret for good" }).click();
  await one.getByRole("dialog").getByRole("button", { name: "Delete for good" }).click();
  await expect(note(one, "Old secret")).toHaveCount(0);
  await expect(async () => {
    await refocus(two);
    await expect(note(two, "Old secret")).toHaveCount(0, { timeout: 1000 });
  }).toPass();
  await two.getByRole("button", { name: "Open the bin" }).click();
  await expect(two.getByText("The bin is empty.")).toBeVisible();
});
