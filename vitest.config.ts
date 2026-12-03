import path from "node:path";
import { cloudflareTest, readD1Migrations } from "@cloudflare/vitest-plugin";
import { defineConfig } from "vitest/config";

/**
 * Testing trophy (see AGENTS.md):
 *   - integration (most tests): run inside workerd with real local D1 via @cloudflare/vitest-plugin
 *   - unit (few): pure domain logic in plain Node
 *   - e2e (smoke): Playwright, configured separately in playwright.config.ts
 */
export default defineConfig({
  test: {
    projects: [
      {
        test: {
          name: "unit",
          include: ["test/unit/**/*.test.ts"],
          environment: "node",
        },
      },
      {
        plugins: [
          cloudflareTest(async () => ({
            config: true,
            // The production entry also loads TanStack Start, which needs its Vite plugin.
            // Integration tests target the API and scheduled handlers through this entry instead.
            main: "./test/integration/worker.ts",
            miniflare: {
              bindings: {
                TEST_MIGRATIONS: await readD1Migrations(
                  path.join(import.meta.dirname, "migrations"),
                ),
              },
            },
          })),
        ],
        test: {
          name: "integration",
          include: ["test/integration/**/*.test.ts"],
          setupFiles: ["./test/integration/apply-migrations.ts"],
        },
      },
    ],
  },
});
