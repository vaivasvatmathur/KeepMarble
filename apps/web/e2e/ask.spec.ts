import { expect, test, type Page } from "@playwright/test";
import { check, fits, newEmail, note, save, signIn, synced } from "./helpers";

const ask = async (page: Page, question: string) => {
  await page.getByLabel("Ask your notes").fill(question);
  await page.getByRole("button", { name: "Ask", exact: true }).click();
  return page.getByRole("article", { name: question });
};

test("an answer cites its notes, keeps the web apart, and can be saved", async ({ page }) => {
  await signIn(page, newEmail());
  await save(page, "Rye bread\nBake the rye loaf for 50 minutes.");
  await synced(page);
  const asked: string[] = [];
  page.on("request", (r) => { if (/\/api\/(ask|web)$/.test(r.url())) asked.push(r.postData() ?? ""); });
  await page.goto("/app/ask");
  const answer = await ask(page, "How long do I bake my rye loaf?");
  await expect(answer).toContainText("Bake the rye loaf for 50 minutes.");
  // The test model also cites source 99, which does not exist.
  await expect(answer).not.toContainText("99");
  await expect(answer.getByRole("link", { name: "Source 1: Rye bread" })).toHaveAttribute("href", /\/app\/note\?id=/);

  await answer.getByRole("button", { name: "Continue on the web" }).click();
  await expect(answer.getByLabel("Search the web for")).toHaveValue("How long bake rye loaf");
  await answer.getByLabel("Search the web for").fill("rye baking time");
  expect(asked).toHaveLength(1);
  await answer.getByRole("button", { name: "Search", exact: true }).click();
  const web = answer.getByRole("region", { name: "From the web" });
  await expect(web.getByRole("link", { name: /^Web source 1/ })).toHaveAttribute("href", "https://example.com/sample");
  await expect(web).not.toContainText("50 minutes");
  expect(JSON.parse(asked[1]!).query).toBe("rye baking time");
  await expect(answer.getByRole("region", { name: "Follow-up questions" }).getByRole("button")).toHaveCount(3);
  await check(page, "answer");
  await fits(page, "answer");

  await answer.getByRole("button", { name: "Save as note" }).click();
  await expect(answer.getByRole("button", { name: "Saved" })).toBeDisabled();
  await page.reload();
  await page.getByRole("button", { name: "How long do I bake my rye loaf?" }).click();
  await expect(page.getByRole("region", { name: "From the web" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Source 1: Rye bread" })).toBeVisible();

  await page.goto("/app/settings");
  await expect(page.getByText("1 of 10")).toBeVisible();
  await expect(page.getByText("1 of 3")).toBeVisible();
  await page.goto("/app");
  await expect(note(page, "How long do I bake my rye loaf?")).toBeVisible();
});

test("private notes and unknown topics get no answer, and count for nothing", async ({ page }) => {
  await signIn(page, newEmail());
  await save(page, "Router password\ncopper lantern");
  await page.getByRole("button", { name: "Make Router password private" }).click();
  await expect(note(page, "Router password")).toContainText("Private");
  await synced(page);
  await page.goto("/app/ask");
  const replies: Promise<string>[] = [];
  page.on("response", (r) => { if (r.url().endsWith("/api/ask")) replies.push(r.text()); });
  await expect(await ask(page, "What is the router password?")).toContainText("Your notes don’t cover this.");
  expect(await replies[0]).not.toContain("copper");
  await page.goto("/app/settings");
  await expect(page.getByText("0 of 10")).toBeVisible();
});

test("with no AI keys, Ask shows matching passages", async ({ page }) => {
  await signIn(page, newEmail());
  await save(page, "Fern care\nKeep the fern out of direct sun.");
  await synced(page);
  await page.goto("http://localhost:3001/app/ask");
  const answer = await ask(page, "How do I care for the fern?");
  await expect(answer).toContainText("No AI model is available right now.");
  await expect(answer.getByRole("link", { name: "Fern care" })).toBeVisible();
  await answer.getByRole("button", { name: "Continue on the web" }).click();
  await answer.getByRole("button", { name: "Search", exact: true }).click();
  await expect(answer).toContainText("Web search is not set up on this server.");
});

test("offline, Ask still finds passages on this device", async ({ page, context }) => {
  await signIn(page, newEmail());
  await save(page, "Fern care\nKeep the fern out of direct sun.");
  await page.goto("/app/ask");
  await expect(page.getByLabel("Ask your notes")).toBeVisible();
  await context.setOffline(true);
  const answer = await ask(page, "fern sun");
  await expect(answer.getByRole("link", { name: "Fern care" })).toBeVisible();
});

test("topics sort notes, and related notes are joined in the tray and in words", async ({ page }) => {
  await signIn(page, newEmail());
  await save(page, "Rye bread\nBake the rye loaf for 50 minutes at 220 degrees.");
  await save(page, "White bread\nBake the white loaf for 40 minutes at 220 degrees.");
  await synced(page);
  await note(page, "Rye bread").getByRole("link").click();
  await page.getByRole("button", { name: "New topic" }).click();
  await page.getByLabel("Topic name").fill("Bread");
  await page.getByRole("button", { name: "Add topic" }).click();
  await expect(page.getByLabel("Topic", { exact: true })).toHaveValue(/.{36}/);
  await expect(async () => {
    await page.reload();
    await expect(page.getByRole("region", { name: "Related notes" }).getByRole("link", { name: "White bread" })).toBeVisible({ timeout: 2500 });
  }).toPass({ timeout: 15_000 });
  await check(page, "note with topic");
  await page.goto("/app");
  await expect(page.getByRole("list", { name: "Topics" })).toContainText("Bread");
  await note(page, "Rye bread").getByRole("link").focus();
  await expect(page.locator(".marble-threads path")).toHaveCount(1);
});
