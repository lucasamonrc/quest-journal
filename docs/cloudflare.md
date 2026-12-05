# Cloudflare and the `cf` CLI

- **Account:** not checked in. Locally, `cf auth login` (or set `CLOUDFLARE_ACCOUNT_ID`).
  Workers Builds runs inside the account it's connected to ([ci.md](ci.md)). Check
  `cf auth whoami` before running anything remote.
- **Finding commands:** use `cf cli search "<task>"` for commands and
  `cf docs search "<question>"` for docs, rather than chaining `--help`. Keep those
  queries free of names, IDs, and domains.
- **D1:** deployed Workers bind `quest-journal` (and `quest-journal-preview` for previews) by
  name. Resource commands take IDs, so `pnpm db:migrate:remote` and `pnpm db:migrate:preview`
  go through [scripts/d1.mjs](../scripts/d1.mjs), which finds the ID by name. Locally the
  database has a fixed placeholder ID (`LOCAL_DB_ID` in
  [cloudflare.config.ts](../cloudflare.config.ts)) that never reaches Cloudflare.
- **Production:** `cf deploy` deploys straight to production. Releases normally go through
  Workers Builds on pushes to main.
- **Previews:** `pnpm preview` (`cf previews deploy`) uploads a preview that binds the
  `quest-journal-preview` D1 and has no cron. Run `pnpm db:migrate:preview` first. Only
  production can reach production data.
- **Local dev:** `pnpm db:migrate:local` once, then `pnpm dev`. Open
  `/cdn-cgi/local/explorer` on the dev URL to inspect data and trigger the cron.
- **npm registry:** the project `.npmrc` pins `@cloudflare/*` to the public npm registry, in
  case a user-level `.npmrc` points that scope somewhere else.

## Access

The Worker doesn't check auth itself. Deployed Workers act as the `OWNER` binding, and
Cloudflare Access decides who gets in. **Without Access, anyone with the URL is the owner.**

1. Zero Trust → Access → Applications → add a **self-hosted** app named "Quest Journal" for
   the production hostname in `cloudflare.config.ts` (`quest.lucasacastro.com`), plus
   `quest-journal.<your-subdomain>.workers.dev` and `*-quest-journal.<your-subdomain>.workers.dev`
   (previews and version URLs). `workersDev` stays on, so the workers.dev URLs must be covered
   too or they bypass Access.
2. Add an **Allow** policy for your email only.
3. For scripts and agents, either sign in with `cloudflared access login <url>` and send the
   `cf-access-token` header, or create a service token and add a **Service Auth** policy for
   it, then send `CF-Access-Client-Id` and `CF-Access-Client-Secret`.
4. To run the smoke tests against a deployment:
   `E2E_BASE_URL=<url> CF_ACCESS_CLIENT_ID=… CF_ACCESS_CLIENT_SECRET=… pnpm test:e2e`.

Keep tokens in the gitignored `.secrets/` or `.dev.vars*`, never in the repo.
