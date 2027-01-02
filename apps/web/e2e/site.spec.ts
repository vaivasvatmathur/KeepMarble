import { expect, test } from "@playwright/test";
import { check, fits, newEmail, save, signIn, synced } from "./helpers";

const every = (sel: string) => `document.querySelectorAll(${JSON.stringify(sel)})`;

test("the scene on the front page follows the words, down and up again", async ({ page }) => {
  for (const [width, height] of [[1280, 800], [390, 844]] as const) {
    await page.setViewportSize({ width, height });
    await page.goto("/");
    const story = page.locator(".story"), chapters = page.locator("[data-chapter]");
    await expect(chapters).toHaveCount(4);
    for (const i of [0, 1, 2, 3, 1]) {
      // Each chapter's own words in the middle of the space that the scene leaves free.
      await page.evaluate(({ i, part }) => {
        const box = document.querySelectorAll("[data-chapter]")[i]!.getBoundingClientRect();
        scrollTo({ top: scrollY + box.top + box.height / 2 - innerHeight * part, behavior: "instant" });
      }, { i, part: width > 1000 ? 0.5 : 0.75 });
      await expect(story, `${width}px, chapter ${i}`).toHaveAttribute("data-at", String(i));
      await expect(chapters.nth(i)).toHaveAttribute("data-now", "");
      await expect(page.locator(".scene")).toBeInViewport({ ratio: 0.9 });
      await expect(chapters.nth(i).getByRole("heading")).toBeInViewport();
    }
  }
});

test("the two boxes on the front page really read links and times, and send nothing", async ({ page }) => {
  await page.goto("/");
  const asked: string[] = [];
  page.on("request", (r) => { if (!r.url().startsWith("http://localhost:3000/_next/")) asked.push(r.url()); });
  await page.getByLabel("Paste any link").fill("https://github.com/denoland/deno/issues/12");
  await expect(page.locator(".link-card")).toContainText("GitHub · Issue 12");
  await expect(page.locator(".link-card")).toContainText("denoland/deno");
  await page.getByLabel("Paste any link").fill("hello");
  await expect(page.getByText("A link starts with https://")).toBeVisible();
  await page.getByRole("button", { name: "Wikipedia" }).click();
  await expect(page.locator(".link-card")).toContainText("Wikipedia · Article");
  await page.getByLabel("Say when, your way").fill("every weekday at 8:30");
  await expect(page.getByRole("status").filter({ hasText: "08:30" })).toContainText(/weekday|Monday/);
  await page.getByLabel("Say when, your way").fill("purple");
  await expect(page.getByText("That isn’t a time yet.")).toBeVisible();
  expect(asked.filter((u) => /github|wikipedia|\/api\//.test(u))).toEqual([]);
});

test("the phone menu opens, is readable, closes on Escape and leads on", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  const menu = page.getByRole("navigation", { name: "Menu" });
  await expect(menu).toBeHidden();
  await page.getByRole("button", { name: "Menu" }).click();
  await expect(menu).toBeVisible();
  await check(page, "phone menu");
  await page.keyboard.press("Escape");
  await expect(menu).toBeHidden();
  await page.getByRole("button", { name: "Menu" }).click();
  await menu.getByRole("link", { name: "Desktop app" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Keepmarble on your desktop" })).toBeVisible();
});

test("with less motion, or without scroll timelines, every word and picture stands in its place", async ({ browser }) => {
  const page = await (await browser.newContext({ reducedMotion: "reduce" })).newPage();
  for (const path of ["/", "/privacy", "/download", "/tour"]) {
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    const following = await page.evaluate(() => document.getAnimations().filter((a) => !(a.timeline instanceof DocumentTimeline)).length);
    expect(following, path).toBe(0);
  }
  // From the first frame on, the words of the headline never stand anywhere else.
  await page.addInitScript(() => {
    const seen = { frames: 0, moved: 0 };
    Object.assign(window, { seen });
    const look = () => {
      const words = [...document.querySelectorAll(".rising > span")];
      if (words.length) seen.frames++;
      if (words.some((el) => getComputedStyle(el).translate !== "none")) seen.moved++;
      requestAnimationFrame(look);
    };
    requestAnimationFrame(look);
  });
  await page.goto("/");
  await expect.poll(() => page.evaluate("seen.frames")).toBeGreaterThan(5);
  expect(await page.evaluate("seen.moved"), "frames with a word out of place").toBe(0);
  expect(await page.evaluate(`[...${every(".comes-forward, .rolls, .settles, .rising > span")}].every((el) => ["none", "0px", "0deg"].includes(getComputedStyle(el).translate) && getComputedStyle(el).scale === "none")`)).toBe(true);
});

test("the contents of a long page mark the part being read, and every link on the public pages works", async ({ page }) => {
  await page.goto("/privacy");
  const list = page.getByRole("navigation", { name: "On this page" });
  await list.getByRole("link", { name: "Shared topics" }).click();
  await expect(page.getByRole("heading", { name: "Shared topics" })).toBeInViewport();
  await expect(list.getByRole("link", { name: "Shared topics" })).toHaveAttribute("aria-current", "true");
  const found = new Set<string>();
  for (const path of ["/", "/privacy", "/tour", "/download", "/sign-in"]) {
    await page.goto(path);
    for (const href of await page.locator("a[href]").evaluateAll((all) => all.map((a) => (a as HTMLAnchorElement).href))) if (href.startsWith("http://localhost:3000")) found.add(href.split("#")[0]!);
    expect(await page.evaluate(() => [...document.querySelectorAll('a[href^="#"]')].filter((a) => !document.getElementById(a.getAttribute("href")!.slice(1))).length), path).toBe(0);
  }
  for (const href of found) expect((await page.request.get(href)).status(), href).toBe(200);
});

test("the tour page passes axe and fits", async ({ page }) => {
  await page.goto("/tour");
  await check(page, "tour page");
  await fits(page, "tour page");
});

test("a picture can be dropped on the box, and other files are refused in words", async ({ page }) => {
  await signIn(page, newEmail());
  const drop = (name: string, type: string) => page.evaluate(({ name, type }) => {
    const form = document.querySelector(".capture")!, data = new DataTransfer();
    data.items.add(new File(["x"], name, { type }));
    for (const kind of ["dragover", "drop"]) form.dispatchEvent(new DragEvent(kind, { dataTransfer: data, bubbles: true, cancelable: true }));
  }, { name, type });
  await drop("plan.pdf", "application/pdf");
  await expect(page.getByText("Only pictures can be dropped here.")).toBeVisible();
  await drop("garden.png", "image/png");
  await expect(page.getByText("garden.png is ready.")).toBeVisible();
  await expect(page.getByText("Only pictures can be dropped here.")).toHaveCount(0);
});

test("Ask offers a first question from your topics, and never from private notes", async ({ page }) => {
  await signIn(page, newEmail(), async () => {
    for (const t of ["Recipes", "Travel"]) await page.getByText(t, { exact: true }).click();
    await page.getByRole("button", { name: "Open my tray" }).click();
  });
  await save(page, "Lemon cake recipe: bake with sugar, flour and butter");
  await synced(page);
  await page.getByRole("link", { name: "Lemon cake recipe: bake with sugar, flour and butter" }).click();
  await page.getByLabel("Topic").selectOption({ label: "Recipes" });
  await synced(page);
  await page.goto("/app/ask");
  const start = page.getByRole("button", { name: "What have I kept about Recipes?" });
  await expect(start).toBeVisible();
  await check(page, "ask, first questions");
  await page.goto("/app");
  await page.getByRole("button", { name: /^Make Lemon cake.* private$/ }).click();
  await synced(page);
  await page.goto("/app/ask");
  await expect(page.getByLabel("Ask your notes")).toBeVisible();
  await expect(start).toHaveCount(0);
});
