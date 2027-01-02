import { defineConfig } from "@playwright/test";

// The widget's screens in a browser. Nothing is started: the files come from dist.
export default defineConfig({ testDir: "test", forbidOnly: Boolean(process.env.CI), use: process.env.CI ? { channel: "chromium" } : { channel: "msedge" }, reporter: process.env.CI ? [["list"], ["github"]] : "list" });
