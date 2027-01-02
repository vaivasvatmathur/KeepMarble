import { createHash, randomBytes, randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { check, newEmail, note, refocus, save, signIn, synced } from "./helpers";

/** Does what the desktop app does: only these functions, with its own key and no session. */
const setting = (name: string) => new RegExp(`^${name}=(.+)$`, "m").exec(readFileSync(".env.local", "utf8"))![1]!.trim();
const call = async (name: string, body: object) => {
  const reply = await fetch(`${setting("NEXT_PUBLIC_SUPABASE_URL")}/rest/v1/rpc/${name}`, {
    method: "POST", headers: { apikey: setting("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY"), "content-type": "application/json" }, body: JSON.stringify(body),
  });
  const text = await reply.text();
  return { status: reply.status, data: text ? JSON.parse(text) : null };
};
const claim = (code: string, token: string) => call("claim_pairing", { p_code: code, p_token_hash: createHash("sha256").update(token).digest("hex"), p_name: "Desk" });

test("a computer is connected with a code, shares notes both ways, and is disconnected", async ({ page }) => {
  await signIn(page, newEmail());
  await save(page, "Pinned\nfor the desk");
  await note(page, "Pinned").getByRole("button", { name: /^Pin/ }).click();
  await save(page, "Not for the desk");
  await synced(page);
  await page.goto("/app/settings");
  await page.getByRole("button", { name: "Connect a computer" }).click();
  const code = (await page.getByRole("img", { name: /^Code:/ }).textContent())!, token = randomBytes(32).toString("hex");
  expect((await claim("WRONG234", token)).data).toBe(false);
  expect((await claim(code.toLowerCase(), token)).data).toBe(true);
  // Typed, but not confirmed yet: the key opens nothing.
  expect((await call("desktop_sync", { p_token: token })).status).toBeGreaterThanOrEqual(400);
  await expect(page.getByText("Connect “Desk”?")).toBeVisible();
  await check(page, "confirm a computer");
  await page.getByRole("button", { name: "Yes, connect it" }).click();
  await expect(page.getByRole("list", { name: "Connected computers" })).toContainText("Desk");

  const { data } = await call("desktop_sync", { p_token: token });
  expect(data.notes.map((n: { title: string }) => n.title)).toEqual(["Pinned"]);
  const content = { title: "From the desk", body_text: "", url: null, is_private: false };
  const body = { p_token: token, p_note_id: randomUUID(), p_edit_id: randomUUID(), p_at: new Date().toISOString(), p_content: content };
  expect((await call("desktop_capture", body)).status).toBe(200);
  expect((await call("desktop_capture", body)).status, "sending it twice is safe").toBe(200);
  await page.goto("/app");
  await refocus(page);
  await expect(note(page, "From the desk")).toHaveCount(1);

  await page.goto("/app/settings");
  await page.getByRole("button", { name: "Disconnect Desk" }).click();
  await expect(page.getByText(/^Desk is disconnected/)).toBeVisible();
  expect((await call("desktop_sync", { p_token: token })).data).toMatchObject({ code: "42501", message: "This computer is not connected" });
});

test("saying no connects nothing", async ({ page }) => {
  await signIn(page, newEmail());
  await page.goto("/app/settings");
  await page.getByRole("button", { name: "Connect a computer" }).click();
  const code = (await page.getByRole("img", { name: /^Code:/ }).textContent())!, token = randomBytes(32).toString("hex");
  await claim(code, token);
  await page.getByRole("button", { name: "No", exact: true }).click();
  await expect(page.getByText("No computer was connected.")).toBeVisible();
  expect((await call("desktop_sync", { p_token: token })).status).toBeGreaterThanOrEqual(400);
});

test("the code in the email signs in, where the link cannot be opened", async ({ page }) => {
  const email = newEmail();
  await page.goto("/sign-in");
  await page.getByLabel("Email").fill(email);
  await page.getByRole("button", { name: "Email me a sign-in link" }).click();
  let code = "";
  await expect(async () => {
    const mail = "http://127.0.0.1:54324/api/v1";
    const found = await (await fetch(`${mail}/search?query=${encodeURIComponent(`to:${email}`)}`)).json();
    code = />(\d{6})</.exec((await (await fetch(`${mail}/message/${found.messages[0].ID}`)).json()).HTML)![1]!;
  }).toPass({ timeout: 10_000 });
  const box = page.getByLabel("Or type the code from the email");
  await box.fill(code === "000000" ? "111111" : "000000");
  await page.getByRole("button", { name: "Sign in with the code" }).click();
  await expect(page.getByText(/That code did not work/)).toBeVisible();
  await box.fill(code);
  await page.getByRole("button", { name: "Sign in with the code" }).click();
  await expect(page.getByRole("button", { name: "Skip for now" })).toBeVisible();
});
