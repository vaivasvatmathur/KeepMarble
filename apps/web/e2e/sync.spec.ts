import { expect, test } from "@playwright/test";
import { readFileSync } from "node:fs";
import { crc32 } from "node:zlib";
import { device, newEmail, note, refocus, save, synced } from "./helpers";

/** A real picture with a place written into its metadata, as phones do. */
function pictureWithPlace(): Buffer {
  const png = readFileSync("public/icon-512.png");
  const body = Buffer.from("tEXtComment\0GPS 26.9124 75.7873", "latin1");
  const length = Buffer.alloc(4), check = Buffer.alloc(4);
  length.writeUInt32BE(body.length - 4);
  check.writeUInt32BE(crc32(body));
  const afterHeader = 33;
  return Buffer.concat([png.subarray(0, afterHeader), length, body, check, png.subarray(afterHeader)]);
}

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
  // Browser two sees it in the bin first, so leaving the tray cannot pass for being deleted.
  await expect(async () => {
    await refocus(two);
    await expect(note(two, "Old secret")).toHaveCount(0, { timeout: 1000 });
  }).toPass();
  await two.getByRole("button", { name: "Open the bin" }).click();
  await expect(note(two, "Old secret")).toBeVisible();
  await one.getByRole("button", { name: "Open the bin" }).click();
  await one.getByRole("button", { name: "Delete Old secret for good" }).click();
  await one.getByRole("dialog").getByRole("button", { name: "Delete for good" }).click();
  await expect(note(one, "Old secret")).toHaveCount(0);
  await expect(async () => {
    await refocus(two);
    await expect(two.getByText("The bin is empty.")).toBeVisible({ timeout: 1000 });
  }).toPass();
});

test("a picture saved offline reaches a second browser, without its location data", async ({ browser }) => {
  const email = newEmail();
  const one = await device(browser, email);
  await one.context().setOffline(true);
  await one.getByLabel("Save a thought or a link").fill("Marble");
  await one.getByLabel("Picture (optional)").setInputFiles({ name: "marble.png", mimeType: "image/png", buffer: pictureWithPlace() });
  await one.getByRole("button", { name: "Save note" }).click();
  await expect(note(one, "Marble").locator("img")).toBeVisible();
  await one.context().setOffline(false);
  await synced(one);
  const two = await device(browser, email);
  await two.getByRole("link", { name: "Marble", exact: true }).click();
  const image = two.getByRole("img", { name: "Marble" });
  await expect(image).toBeVisible();
  expect(await image.evaluate((el: HTMLImageElement) => el.naturalWidth)).toBe(512);
  const stored = await two.evaluate(async () => {
    const name = (await indexedDB.databases()).map((d) => d.name!).find((n) => n.startsWith("keepmarble-"))!;
    const ask = <T>(r: IDBRequest<T>) => new Promise<T>((done, fail) => { r.onsuccess = () => done(r.result); r.onerror = () => fail(r.error); });
    const db = await ask(indexedDB.open(name));
    const [file] = await ask(db.transaction("files").objectStore("files").getAll());
    return { type: file.blob.type, text: new TextDecoder("latin1").decode(await file.blob.arrayBuffer()) };
  });
  expect(stored.type).toBe("image/webp");
  expect(stored.text).not.toContain("GPS 26.9124");
});

test("a file that is not a picture is explained, and the text is kept", async ({ browser }) => {
  const page = await device(browser, newEmail());
  await page.getByLabel("Save a thought or a link").fill("Keep me");
  await page.getByLabel("Picture (optional)").setInputFiles({ name: "x.png", mimeType: "image/png", buffer: Buffer.from("no") });
  await page.getByRole("button", { name: "Save note" }).click();
  await expect(page.getByText("That file is not a picture")).toBeVisible();
  await expect(page.getByLabel("Save a thought or a link")).toHaveValue("Keep me");
});
