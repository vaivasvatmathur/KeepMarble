import { defineConfig } from "@playwright/test";

const ci = Boolean(process.env.CI);
export default defineConfig({
  testDir: "e2e",
  fullyParallel: true,
  forbidOnly: ci,
  // Retries would hide timing faults in sync.
  retries: 0,
  workers: 4,
  timeout: 30_000,
  expect: { timeout: 7_000 },
  use: {
    baseURL: "http://localhost:3000",
    trace: "retain-on-failure",
    // On a developer's PC, the installed Edge saves a browser download.
    // It also uses the graphics card, as people's browsers do. CI has none and gets the 2D painter.
    ...(ci ? {} : { channel: "msedge", launchOptions: { args: ["--enable-gpu", "--use-angle=d3d11", "--ignore-gpu-blocklist"] } }),
  },
  webServer: { command: "pnpm start", url: "http://localhost:3000", reuseExistingServer: !ci, timeout: 30_000 },
});
