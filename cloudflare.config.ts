import { bindings, defineConfig, triggers } from "cf/config";
import * as entrypoint from "./src/server.ts" with { type: "cf-worker" };

// The account comes from CLOUDFLARE_ACCOUNT_ID (or `cf auth login`). Deployed databases are
// bound by name and provisioned on first deploy. The production hostname below is the one
// account-specific value checked in.
const databases = {
  production: { name: "quest-journal" },
  // Previews (`cf previews deploy`) must never touch production data.
  preview: { name: "quest-journal-preview" },
};

/**
 * Local-only ID for `cf dev` and tests, because `cf d1 migrations apply --local` takes an ID.
 * It never reaches Cloudflare. Keep in sync with `db:migrate:local` in package.json.
 */
export const LOCAL_DB_ID = "00000000-0000-4000-8000-00000000d1d1";

export default defineConfig(({ isPreview, mode }) => ({
  worker: {
    name: "quest-journal",
    entrypoint,
    compatibilityDate: "2026-11-23",
    observability: { enabled: true },
    workersDev: true,
    // Production only. Previews stay on workers.dev and must not take this hostname.
    // Cloudflare Access has to cover this domain and the workers.dev URLs (docs/cloudflare.md).
    domains: isPreview ? [] : ["quest.lucasacastro.com"],
    env: {
      DB: bindings.d1(
        isPreview
          ? databases.preview
          : mode === "development" || mode === "test"
            ? { ...databases.production, id: LOCAL_DB_ID }
            : databases.production,
      ),
      // Single-user app: every request acts as this owner. Cloudflare Access in front of the
      // Worker is what keeps everyone else out (docs/cloudflare.md).
      OWNER: bindings.text("owner"),
      // "development" (cf dev) and "test" (vitest) allow a per-request owner override so
      // tests stay isolated. Deployed Workers ("preview", "production") never do.
      ENVIRONMENT: bindings.text(
        isPreview ? "preview" : mode === "development" || mode === "test" ? mode : "production",
      ),
    },
    // New weekly page every Sunday 00:00 UTC (docs/DESIGN.md §1). Production only.
    triggers: isPreview ? [] : [triggers.scheduled({ schedule: "0 0 * * SUN" })],
  },
}));
