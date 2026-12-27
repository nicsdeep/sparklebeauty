import { defineConfig } from "@playwright/test";

// Smoke tests run against a deployed site (default: production). They only read pages, sign in to
// demo accounts and use the browser-side cart; they never place orders or change data.
export default defineConfig({
  testDir: "tests",
  timeout: 60_000,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["list"], ["github"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL: process.env.BASE_URL ?? "https://sparklebeauty.vercel.app",
    trace: "off",
    // CI uses the Chrome already on GitHub's runners (PW_CHANNEL=chrome), so no browser download.
    channel: process.env.PW_CHANNEL || undefined,
  },
  projects: [
    { name: "source", testMatch: /source\.spec\.ts/ },
    { name: "site", testMatch: /(site|checkout)\.spec\.ts/, use: { browserName: "chromium" } },
  ],
});
