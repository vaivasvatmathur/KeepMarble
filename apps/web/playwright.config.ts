import { defineConfig } from "@playwright/test";

const ci = Boolean(process.env.CI);
// SOFT=1 leaves the graphics card out. SOFT=imitated lets the processor pretend to be one: very heavy, so one test at a time.
const soft = process.env.SOFT;
const card = soft && soft !== "imitated" ? ["--disable-gpu"] : soft ? ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] : ["--enable-gpu", "--use-angle=d3d11", "--ignore-gpu-blocklist"];
export default defineConfig({
  testDir: "e2e",
  fullyParallel: true,
  forbidOnly: ci,
  // Retries would hide timing faults in sync.
  retries: 0,
  // GitHub's machine has few cores, and each browser there also does the work of a graphics card.
  workers: ci ? 2 : 4,
  // On GitHub, a failed test shows its reason on the page of the run.
  reporter: ci ? [["list"], ["github"]] : "list",
  timeout: 30_000,
  expect: { timeout: 7_000 },
  use: {
    baseURL: "http://localhost:3000",
    trace: "retain-on-failure",
    // On a developer's PC, the installed Edge saves a browser download.
    // It also uses the graphics card, as people's browsers do. CI has none and gets the 2D painter.
    // There, "chromium" is the whole browser. The default is a cut-down one without notifications.
    ...(ci ? { channel: "chromium" } : { channel: "msedge", launchOptions: { args: card } }),
  },
  webServer: [
    { command: "pnpm start", url: "http://localhost:3000", reuseExistingServer: !ci, env: { AI_FAKE: "on" }, timeout: 30_000 },
    // The same build with every AI key missing, whatever .env.local holds.
    { command: "pnpm start --port 3001", url: "http://localhost:3001", reuseExistingServer: !ci, timeout: 30_000,
      env: { AI_FAKE: "off", GROQ_API_KEY: "", CLOUDFLARE_ACCOUNT_ID: "", CLOUDFLARE_API_TOKEN: "", TAVILY_API_KEY: "" } },
  ],
});
