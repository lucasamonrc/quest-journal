import { defineConfig, devices } from "@playwright/test";

/**
 * Smoke tests only (the tip of the testing trophy).
 *   - Locally: starts `cf dev` and runs against it.
 *   - Against a deployment: set E2E_BASE_URL. Behind Cloudflare Access, also set
 *     CF_ACCESS_CLIENT_ID and CF_ACCESS_CLIENT_SECRET (an Access service token).
 */
const baseURL = process.env.E2E_BASE_URL ?? "http://localhost:5173";
const accessHeaders: Record<string, string> =
  process.env.CF_ACCESS_CLIENT_ID && process.env.CF_ACCESS_CLIENT_SECRET
    ? {
        "CF-Access-Client-Id": process.env.CF_ACCESS_CLIENT_ID,
        "CF-Access-Client-Secret": process.env.CF_ACCESS_CLIENT_SECRET,
      }
    : {};

export default defineConfig({
  testDir: "e2e",
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["list"], ["junit", { outputFile: "e2e-results.xml" }]] : "list",
  use: { baseURL, extraHTTPHeaders: accessHeaders, trace: "retain-on-failure" },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: process.env.E2E_BASE_URL
    ? undefined
    : {
        command: "pnpm dev --port 5173 --strictPort",
        url: baseURL,
        reuseExistingServer: !process.env.CI,
        // `cf dev` ignores SIGTERM, so teardown would wait out the default timeout.
        gracefulShutdown: { signal: "SIGINT", timeout: 5000 },
      },
});
