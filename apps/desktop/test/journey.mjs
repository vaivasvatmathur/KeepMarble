// Walks the gate of Phase 5 with the real program on Windows: node test/journey.mjs <path to keepmarble-desktop.exe>
// Build it with --features tauri/custom-protocol,journey. That opens the debugging port used here; WebView2 ignored the usual
// environment variable on GitHub's machine.
// The server is played here, because GitHub's Windows machines cannot run our database. Its answers have the shape that
// supabase/tests/desktop.test.sql and apps/web/e2e/desktop.spec.ts check against the real one.
import { execFileSync, spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, readFileSync, rmSync } from "node:fs";
import { createServer } from "node:http";
import { join } from "node:path";
import { chromium } from "@playwright/test";

const exe = process.argv[2], folder = join(process.env.LOCALAPPDATA, "app.keepmarble.desktop"), copy = join(folder, "copy.json");
if (!exe || !existsSync(exe)) throw new Error("Give the path to the built program.");
if (existsSync(copy)) throw new Error(`${copy} exists. This test would overwrite a real person's copy, so it stops.`);
const wait = (ms) => new Promise((done) => setTimeout(done, ms));
async function until(what, check, ms = 20_000) {
  const end = Date.now() + ms;
  let last;
  while (Date.now() < end) { try { const v = await check(); if (v) return v; } catch (e) { last = e; } await wait(250); }
  throw new Error(`Never happened: ${what}${last ? ` (${last.message})` : ""}`);
}
const step = (text) => console.log(`ok  ${text}`);
const must = (fact, text) => { if (!fact) throw new Error(text); };
const ps = (file, ...args) => execFileSync("powershell", ["-NoProfile", "-ExecutionPolicy", "Bypass", "-File", join(import.meta.dirname, file), ...args.map(String)], { encoding: "utf8" }).trim();
const windows = (close = "") => ps("window.ps1", "-Id", app.pid, ...(close ? ["-Close", close] : [])).split(/\r?\n/).filter(Boolean).map((l) => { const [title, sides, top] = l.split("|"); return { title, sides: Number(sides), top: Number(top) }; });

// ---- the server
const at = (ms) => new Date(Date.now() + ms).toISOString();
const world = { claimed: null, confirmed: false, captures: [], reminders: [] };
const notes = [{ id: "11111111-1111-4111-8111-111111111111", title: "Pinned before the restart", text: "", url: null, is_private: false, is_pinned: true, in_topic: false, updated_at: at(0) }];
function rpc(name, b) {
  if (name === "claim_pairing") { if (b.p_code !== "ABCD-2345") return [200, false]; world.claimed = b.p_token_hash; return [200, true]; }
  if (!world.confirmed || createHash("sha256").update(b.p_token).digest("hex") !== world.claimed) return [403, { code: "42501", message: "This computer is not connected" }];
  if (name === "desktop_capture") { world.captures.push(b); return [200, "saved"]; }
  if (name === "desktop_sync") return [200, { notes, reminders: world.reminders, topics: [], now: at(0) }];
  return [204, null];
}
const handle = (req, res) => {
  let body = "";
  req.on("data", (d) => { body += d; }).on("end", () => {
    if (!req.url.startsWith("/rest/")) return res.writeHead(200, { "content-type": "text/html" }).end("<title>Site</title><h1>The website</h1>");
    const [status, answer] = rpc(req.url.split("/").pop(), JSON.parse(body));
    res.writeHead(status, { "content-type": "application/json" }).end(answer === null ? "" : JSON.stringify(answer));
  });
};
let servers = [];
const online = () => Promise.all([3000, 54321].map((port) => new Promise((ok) => servers.push(createServer(handle).listen(port, () => ok())))));
const offline = async () => { await Promise.all(servers.map((s) => new Promise((ok) => { s.close(ok); s.closeAllConnections(); }))); servers = []; };

// ---- the program
let app, browser, said = "";
async function start() {
  app = spawn(exe, [], { stdio: ["ignore", "pipe", "pipe"] });
  for (const stream of [app.stdout, app.stderr]) stream.on("data", (d) => { said += d; process.stdout.write(d); });
  browser = await until("the widget can be reached", () => chromium.connectOverCDP("http://127.0.0.1:9222"), 40_000);
  return until("the widget's page", () => page("tauri.localhost"));
}
const page = (host) => browser.contexts().flatMap((c) => c.pages()).find((p) => p.url().includes(host));
/** What can be known from outside when the widget cannot be reached. */
function state() {
  const ask = (command) => { try { return execFileSync("powershell", ["-NoProfile", "-Command", command], { encoding: "utf8" }).trim(); } catch (e) { return String(e.message).slice(0, 200); } };
  return [`program: ${app?.exitCode === null ? "running" : `ended with ${app?.exitCode}`}`, `it said: ${said.slice(-700) || "nothing"}`,
    `windows: ${app?.exitCode === null ? JSON.stringify(windows()) : "-"}`,
    `webview: ${ask("Get-CimInstance Win32_Process -Filter \"Name='msedgewebview2.exe'\" | Where-Object { $_.CommandLine -notmatch '--type=' } | ForEach-Object { $_.CommandLine }").slice(0, 1400) || "no process"}`].join("\n");
}
async function kill() {
  await browser?.close().catch(() => undefined);
  try { execFileSync("taskkill", ["/F", "/T", "/PID", String(app.pid)], { stdio: "ignore" }); } catch { /* it had ended */ }
  await wait(3000);
}
const saved = () => JSON.parse(readFileSync(copy, "utf8"));

let failed = false;
try {
  await online();
  let w = await start();
  await until("the setup screen", () => w.getByLabel("Code").isVisible());
  const own = windows().find((x) => x.title === "Keepmarble widget");
  must(own, "The widget has no window.");
  must(own.sides === 0 && own.top === 0, `The widget has a frame: ${own.sides} px at the sides, ${own.top} px above and below.`);
  step("the widget opens without a frame and asks for a code");

  await w.getByLabel("Code").fill("WRONG");
  await w.getByRole("button", { name: "Connect", exact: true }).click();
  await until("a wrong code is refused", () => w.getByText(/That code did not work/).isVisible());
  await w.getByLabel("Code").fill("ABCD-2345");
  await w.getByRole("button", { name: "Connect", exact: true }).click();
  await until("it waits for the website", () => w.getByText("Now say yes on the website", { exact: true }).isVisible());
  must(!existsSync(copy) || !readFileSync(copy, "utf8").includes("Pinned before"), "Notes came before the person said yes.");
  world.confirmed = true;
  await until("the pins", () => w.getByText("Pinned before the restart", { exact: true }).isVisible());
  step("it is paired, and shows pins only after the website said yes");

  await w.getByRole("button", { name: "Open", exact: true }).click();
  const main = await until("the main window", () => page("localhost:3000"));
  const answer = await main.evaluate(async () => { try { return `answered ${JSON.stringify(await window.__TAURI_INTERNALS__.invoke("look"))}`; } catch (e) { return `refused: ${e}`; } });
  must(answer.startsWith("refused"), `The website could call the program: ${answer.slice(0, 200)}`);
  step(`the website's window has no native access (${answer.slice(0, 90)})`);
  windows("Keepmarble");
  await until("the main window is gone", () => !windows().some((x) => x.title === "Keepmarble"));
  await wait(2000);
  must(app.exitCode === null && windows().some((x) => x.title === "Keepmarble widget"), "Closing the main window stopped the widget.");
  step("closing the main window keeps the widget");

  // Far enough ahead for a sync (up to a minute) and a restart, so the program is running when it is due.
  const due = Date.now() + 120_000;
  const ring = { id: "22222222-2222-4222-8222-222222222222", note_id: notes[0].id, title: "Ring", fired_at: null, times: [{ occurrence: new Date(due).toISOString(), show: new Date(due).toISOString() }] };
  world.reminders = [ring];
  await until("the reminder reached the computer", () => saved().copy.reminders.length === 1, 70_000);
  await offline();
  await w.getByLabel("Save a thought or a link").fill("Written with no internet");
  await w.keyboard.press("Enter");
  await until("the note waits", () => w.getByText("Waits to be sent", { exact: true }).isVisible());
  await kill();
  w = await start();
  await until("pins and the waiting note after a restart", async () => await w.getByText("Pinned before the restart", { exact: true }).isVisible() && await w.getByText("Written with no internet", { exact: true }).isVisible());
  await until("it says it is offline", () => w.getByText(/^Offline\./).isVisible(), 30_000);
  step("after a restart with no internet, pins and the unsent note are there");

  await until("the reminder rang", () => Object.keys(saved().rung).length === 1, 130_000);
  const late = Object.values(saved().rung)[0] - Math.floor(due / 1000);
  must(late >= 0 && late <= 3, `The reminder rang ${late} s late.`);
  await until("the widget shows it", () => w.getByText("Reminder: now", { exact: true }).isVisible());
  step(`the reminder rang offline, ${late} s after its time`);

  await online();
  await until("the note reached the server", () => world.captures.length > 0, 75_000);
  await until("nothing waits", async () => !(await w.getByText("Waits to be sent", { exact: true }).isVisible()));
  must(world.captures.length === 1 && world.captures[0].p_content.title === "Written with no internet", "The note was sent wrongly.");
  must(Object.keys(saved().rung).length === 1, "The reminder rang again.");
  step("back online, the note was sent once and nothing rang twice");

  // The debugging connection keeps the page busy, so it is closed before measuring.
  await browser.close();
  const [cpu, memory, shared, count] = ps("measure.ps1", "-Id", app.pid).split("|");
  const figures = `${cpu}% of the processor at rest, ${memory} MB of memory of its own (${shared} MB when shared pages count each time), ${count} processes`;
  console.log(process.env.CI ? `::notice title=Desktop app at rest::${figures}` : figures);
  browser = await chromium.connectOverCDP("http://127.0.0.1:9222");
  w = await until("the widget again", () => page("tauri.localhost"));

  world.confirmed = false;
  await until("it was disconnected", () => w.getByText("This computer was disconnected.", { exact: true }).isVisible(), 75_000);
  const left = readFileSync(copy, "utf8");
  must(!left.includes("Pinned before") && !left.includes("Written with") && !left.includes("Ring"), "Notes were left on the computer.");
  must(!/keepmarble/i.test(execFileSync("cmdkey", ["/list"], { encoding: "utf8" })), "The key was left in the keychain.");
  step("after it is disconnected on the web, no notes and no key are left");
} catch (error) {
  failed = true;
  // GitHub shows only annotations to people who are not signed in, and wants line breaks written as %0A.
  const report = `${error.message}\n${state()}`;
  console.log(process.env.CI ? `::error title=Desktop journey::${report.replaceAll("%", "%25").replaceAll("\r", "").replaceAll("\n", "%0A")}` : report);
  for (const p of browser?.contexts().flatMap((c) => c.pages()) ?? []) console.log(p.url(), (await p.locator("body").innerText().catch(() => "")).slice(0, 600));
} finally {
  await kill();
  await offline();
  rmSync(folder, { recursive: true, force: true });
}
process.exit(failed ? 1 : 0);
