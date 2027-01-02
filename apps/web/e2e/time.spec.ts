import { expect, test } from "@playwright/test";
import { check, device, fits, newEmail, note, save, signIn, synced } from "./helpers";

test("a reminder in plain words comes due, is snoozed, and is done", async ({ page, browser }) => {
  // The real clock runs: the reminder is a minute away.
  test.setTimeout(120_000);
  const email = newEmail();
  await signIn(page, email);
  await save(page, "Call the plumber");
  await page.getByRole("button", { name: "Set a reminder for Call the plumber" }).click();
  const dialog = page.getByRole("dialog");
  const words = dialog.getByLabel("When? Say it your way");
  await words.fill("when pigs fly");
  await expect(dialog).toContainText("I can’t read that as a time");
  await expect(dialog.getByRole("button", { name: "Save reminder" })).toBeDisabled();
  await words.fill("every weekday at 8:30");
  await expect(dialog.getByRole("status").first()).toContainText(/08:30, then every weekday \(.+ Time\)/);
  await check(page, "reminder");
  await fits(page, "reminder");
  await words.fill("in 1 minute");
  await expect(dialog.getByLabel("Repeat")).toHaveValue("");
  await dialog.getByRole("button", { name: "Save reminder" }).click();
  await synced(page);
  const other = await device(browser, email);
  await expect(note(other, "Call the plumber")).toContainText("Due today");

  const waiting = page.getByRole("region", { name: "Waiting for you" });
  await expect(waiting).toContainText("Call the plumber", { timeout: 75_000 });
  // Checked from the top, where nothing is under the menu: the tour scrolled a little after the first note.
  await page.evaluate(() => scrollTo({ top: 0, behavior: "instant" }));
  await check(page, "waiting");
  await fits(page, "waiting");
  await waiting.getByRole("button", { name: "Remind me again: 10 minutes" }).click();
  await expect(waiting).toHaveCount(0);
  await synced(page);
  await page.reload();
  await expect(note(page, "Call the plumber")).toContainText(/Due today|Reminder/);
  await expect(waiting).toHaveCount(0);
});

test("a reminder is set offline, survives a reload, and reaches another browser", async ({ page, context, browser }) => {
  const email = newEmail();
  await signIn(page, email);
  await save(page, "Renew the passport");
  await synced(page);
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => undefined));
  await context.setOffline(true);
  await note(page, "Renew the passport").getByRole("link").click();
  await page.getByRole("button", { name: "Remind me" }).click();
  await page.getByRole("button", { name: "Tomorrow", exact: true }).click();
  await page.getByRole("button", { name: "Save reminder" }).click();
  await expect(page.getByRole("button", { name: /^Reminder: .+ 09:00$/ })).toBeVisible();
  await context.setOffline(false);
  await synced(page);
  const other = await device(browser, email);
  await expect(note(other, "Renew the passport")).toContainText("Reminder");
});

test("deletion rules warn about a later reminder, and ask twice before deleting for good", async ({ page }) => {
  await signIn(page, newEmail());
  await save(page, "Concert ticket");
  await note(page, "Concert ticket").getByRole("link").click();
  await page.getByRole("button", { name: "Remind me" }).click();
  await page.getByLabel("When? Say it your way").fill("in 60 days");
  await page.getByRole("button", { name: "Save reminder" }).click();
  await page.getByRole("button", { name: "Set a deletion rule" }).click();
  await expect(page.getByRole("dialog")).toContainText("after the note is gone");
  await check(page, "deletion rule");
  await fits(page, "deletion rule");
  await page.getByLabel("Deletion date").fill(new Date().toISOString().slice(0, 10));
  await expect(page.getByRole("button", { name: "Save rule" })).toBeDisabled();
  await page.getByRole("radio", { name: "When I have not opened it for" }).check();
  await page.getByLabel("Days without opening").fill("120");
  await page.getByRole("checkbox", { name: /^Delete for good/ }).check();
  await page.getByRole("button", { name: "Save rule" }).click();
  await expect(page.getByText("Delete it for good when the time comes?")).toBeVisible();
  await expect(page.getByRole("button", { name: /^Goes on/ })).toHaveCount(0);
  await page.getByRole("button", { name: "Yes, delete for good" }).click();
  await expect(page.getByRole("button", { name: /^Goes on/ })).toBeVisible();
  await synced(page);
  await page.reload();
  await expect(page.getByRole("button", { name: /^Goes on/ })).toBeVisible();
});

test("one occurrence is one notification, however often it arrives", async ({ page, context }) => {
  await context.grantPermissions(["notifications"], { origin: "http://localhost:3000" });
  await signIn(page, newEmail());
  await save(page, "Feed the cat");
  await synced(page);
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => undefined));
  const cdp = await context.newCDPSession(page);
  const found = new Promise<string>((done) => cdp.on("ServiceWorker.workerRegistrationUpdated", (e) => { if (e.registrations[0]) done(e.registrations[0].registrationId); }));
  await cdp.send("ServiceWorker.enable");
  const registrationId = await found;
  const push = (data: object) => cdp.send("ServiceWorker.deliverPushMessage", { origin: "http://localhost:3000", registrationId, data: JSON.stringify(data) });
  // No reminder id: a sync rightly closes the notification of a reminder that does not exist.
  const message = { tag: "r:1", title: "Feed the cat", body: "Your reminder", note: crypto.randomUUID(), reminder: null, occurrence: "2027-01-01T09:00:00Z" };
  await push(message);
  await push(message);
  const shown = () => page.evaluate(async () => (await (await navigator.serviceWorker.ready).getNotifications()).map((n) => n.title));
  await expect.poll(shown).toEqual(["Feed the cat"]);
  await push({ ...message, tag: "r:2" });
  await expect.poll(async () => (await shown()).length).toBe(2);
});

test("quiet hours are kept, and the buttons on a notification need a session", async ({ page }) => {
  const answer = () => page.request.post("/api/remind", { data: { id: crypto.randomUUID(), occurrence: "2027-01-01T09:00:00Z", action: "done" }, headers: { origin: "http://localhost:3000" } });
  expect((await answer()).status()).toBe(401);
  await signIn(page, newEmail());
  expect((await answer()).status()).toBe(200);
  await page.goto("/app/settings");
  await page.getByRole("checkbox", { name: /^Quiet hours/ }).check();
  await expect(page.getByLabel("From")).toHaveValue("22:00");
  await page.getByLabel("From").fill("21:15");
  await page.getByLabel("From").blur();
  await expect(page.getByText("Saved", { exact: true }).last()).toBeVisible();
  await check(page, "settings with quiet hours");
  await fits(page, "settings with quiet hours");
  await page.reload();
  await expect(page.getByLabel("From")).toHaveValue("21:15");
});
