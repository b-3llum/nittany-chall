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
    env: { AI_MOCK: "1", MAILBOX_DIR: ".mailbox" },
  },
});
