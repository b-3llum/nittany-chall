import { defineConfig, devices } from "@playwright/test";

/**
 * End-to-end tests against a LOCAL dev server (localhost only) with mocked AI and a file mailbox.
 * Requires .env.local (test DB via SSH tunnel). Run: npx playwright test
 */
export default defineConfig({
  testDir: "e2e",
  timeout: 120_000,
  expect: { timeout: 20_000 },
  fullyParallel: false,
  workers: 1,
  reporter: [["list"]],
  use: { baseURL: "http://localhost:3000", trace: "retain-on-failure", ...devices["Desktop Chrome"] },
  webServer: {
    command: "npm run dev",
    url: "http://localhost:3000",
    reuseExistingServer: false,
    timeout: 180_000,
    // LATENCY=1 runs e2e/latency.spec.ts against the real AI
    env: { AI_MOCK: process.env.LATENCY || process.env.DEMO ? "0" : "1", MAILBOX_DIR: ".mailbox", REQUIRE_EMAIL_VERIFICATION: "1" },
  },
});
