import { readFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";
import { check, fits, newEmail, note, save, signIn, synced } from "./helpers";

test("the name reaches another browser", async ({ page, browser }) => {
  const email = newEmail();
  await signIn(page, email);
  await page.goto("/app/settings");
  await page.getByLabel("Your name").fill("Asha");
  await page.getByRole("button", { name: "Save name" }).click();
  await expect(page.getByText("Saved", { exact: true })).toBeVisible();
  const two = await (await browser.newContext()).newPage();
  await signIn(two, email);
  await expect(two.getByRole("heading", { level: 1 })).toContainText("Asha");
});

test("the welcome page sets the name and topics", async ({ page }) => {
  await signIn(page, newEmail(), async () => {
    await check(page, "welcome");
    await fits(page, "welcome");
    await page.getByLabel("What should we call you?").fill("Tomas");
    await page.getByText("Recipes", { exact: true }).click();
    await page.getByText("Travel", { exact: true }).click();
    await page.getByRole("button", { name: "Open my tray" }).click();
  });
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Tomas");
  await save(page, "Lentil soup recipe\nCook the lentils with onion, carrot and cumin.");
  await expect(page.getByText("Kept. That’s one less thing to carry around.")).toBeVisible();
  await note(page, "Lentil soup recipe").getByRole("link").click();
  await expect(page.getByLabel("Topic", { exact: true }).locator("option")).toHaveText(["None", "Recipes", "Travel"]);
  await expect(page.getByLabel("Topic", { exact: true }).locator("option:checked")).toHaveText("Recipes");
});

test("Today asks a question, shows the week, and brings an old note back", async ({ page }) => {
  await signIn(page, newEmail());
  await save(page, "Fresh one");
  await page.evaluate(async () => {
    const name = (await indexedDB.databases()).map((d) => d.name!).find((n) => /^keepmarble-.{36}$/.test(n))!;
    const ask = <T>(r: IDBRequest<T>) => new Promise<T>((done, fail) => { r.onsuccess = () => done(r.result); r.onerror = () => fail(r.error); });
    const store = (await ask(indexedDB.open(name))).transaction("notes", "readwrite").objectStore("notes");
    const [first] = await ask(store.getAll());
    const then = new Date(Date.now() - 90 * 86_400_000).toISOString();
    await ask(store.put({ ...first, id: crypto.randomUUID(), title: "Forgotten plan", created_at: then, updated_at: then }));
    await ask(store.put({ ...first, id: crypto.randomUUID(), title: "Old secret", is_private: true, created_at: then, updated_at: then }));
  });
  await page.goto("/app/today");
  const look = page.getByRole("region", { name: "Worth another look" });
  await expect(look).toContainText("Forgotten plan");
  await look.getByRole("button", { name: "Show another" }).click();
  await expect(look).not.toContainText("Old secret");
  await expect(page.getByText("You kept one thing this week.")).toBeVisible();
  await page.getByLabel("Your answer").fill("The light on the water");
  await page.getByRole("button", { name: "Save note" }).click();
  await expect(page.getByText("You kept 2 things this week.")).toBeVisible();
  await check(page, "today");
  await fits(page, "today");
  await look.getByRole("button", { name: "Let it go" }).click();
  await expect(look).not.toContainText("Forgotten plan");
  await expect(page.getByRole("region", { name: "Pick up where you left off" })).not.toContainText("Forgotten plan");
  await page.getByRole("button", { name: "Undo" }).click();
  // It is back, and counts as touched today.
  await expect(page.getByRole("region", { name: "Pick up where you left off" })).toContainText("Forgotten plan");
});

test("a topic is shared by link, without private notes, until it is stopped", async ({ page, browser }) => {
  await signIn(page, newEmail());
  await save(page, "Porto hostel\nAsk for the room at the back.");
  await save(page, "Passport number\nkept safe");
  await page.getByRole("button", { name: "Make Passport number private" }).click();
  await synced(page);
  for (const [title, first] of [["Porto hostel", true], ["Passport number", false]] as const) {
    await note(page, title).getByRole("link").click();
    if (first) {
      await page.getByRole("button", { name: "New topic" }).click();
      await page.getByLabel("Topic name").fill("Trip");
      await page.getByRole("button", { name: "Add topic" }).click();
    } else await page.getByLabel("Topic", { exact: true }).selectOption({ label: "Trip" });
    await expect(page.getByLabel("Topic", { exact: true }).locator("option:checked")).toHaveText("Trip");
    await page.getByRole("link", { name: "Back to the tray" }).click();
  }
  await page.getByRole("list", { name: "Topics" }).getByRole("button", { name: /^Trip/ }).click();
  await page.getByRole("button", { name: "Share Trip" }).click();
  await page.getByRole("button", { name: "Make a link" }).click();
  const link = await page.getByLabel("Your link").inputValue();
  await check(page, "share");
  const visitor = await (await browser.newContext()).newPage();
  await visitor.goto(link);
  await expect(visitor.getByRole("heading", { name: "Porto hostel" })).toBeVisible();
  expect(await visitor.content()).not.toContain("Passport number");
  await check(visitor, "shared page");
  await fits(visitor, "shared page");
  await page.getByRole("button", { name: "Stop sharing" }).click();
  await expect(page.getByRole("button", { name: "Stop sharing" })).toHaveCount(0);
  expect((await visitor.goto(link))!.status()).toBe(404);
});

test("search finds a note by its meaning, and kinds filter the tray", async ({ page }) => {
  await signIn(page, newEmail());
  await save(page, "Red lentil dal\nSimmer lentils with turmeric. Fry cumin and garlic last.");
  await save(page, "Lawnmower\nTakes SAE 30 oil.");
  await save(page, "https://github.com/example/none");
  await synced(page);
  await page.getByRole("list", { name: "Kinds" }).getByRole("button", { name: /^Code/ }).click();
  await expect(page.getByRole("list", { name: "Notes" }).getByRole("listitem")).toHaveCount(1);
  await page.getByRole("list", { name: "Kinds" }).getByRole("button", { name: /^Code/ }).click();
  await expect(async () => {
    await page.getByRole("searchbox").fill("");
    await page.getByRole("searchbox").fill("cooking an Indian dinner with pulses");
    await expect(page.getByRole("list", { name: "Close in meaning" })).toContainText("Red lentil dal", { timeout: 2500 });
  }).toPass({ timeout: 15_000 });
  await expect(page.getByRole("list", { name: "Close in meaning" })).not.toContainText("Lawnmower");
});

test("notes can be taken away, and the account deleted", async ({ page }) => {
  const email = newEmail();
  await signIn(page, email);
  await save(page, "Take me along\nword for word");
  await synced(page);
  await page.goto("/app/settings");
  const file = page.waitForEvent("download");
  await page.getByRole("button", { name: "Save as JSON" }).click();
  const saved = JSON.parse(await readFile(await (await file).path(), "utf8"));
  expect(saved.notes).toHaveLength(1);
  expect(saved.notes[0]).toMatchObject({ title: "Take me along", body_text: "word for word" });
  await page.getByRole("button", { name: "Delete account" }).click();
  await page.getByRole("button", { name: "Delete everything" }).click();
  await expect(page).toHaveURL("http://localhost:3000/");
  await page.goto("/app");
  await expect(page).toHaveURL(/\/sign-in$/);
  // The same address starts from nothing.
  await signIn(page, email);
  await expect(page.getByText("Your tray is empty, for now.")).toBeVisible();
});

test("the health check answers, and too many requests are refused", async ({ page }) => {
  expect(await (await page.request.get("/api/health")).json()).toEqual({ app: "up", database: "up" });
  await signIn(page, newEmail());
  const ask = () => page.request.post("/api/web", { data: { query: "", messageId: null }, headers: { origin: "http://localhost:3000" } });
  const statuses = [];
  for (let i = 0; i < 7; i++) statuses.push((await ask()).status());
  expect(statuses).toEqual([400, 400, 400, 400, 400, 400, 429]);
});
