# Deploys

There's no separate CI. Cloudflare **Workers Builds** watches this GitHub repo and builds every
push inside your Cloudflare account, so no API tokens live in GitHub. Run `pnpm check` and
`pnpm test:e2e` locally before pushing (the git hooks below cover format and lint).

| Push to          | Build command              | Deploy command                                  |
| ---------------- | -------------------------- | ----------------------------------------------- |
| `main`           | `pnpm types && pnpm check` | `pnpm db:migrate:remote && pnpm exec cf deploy` |
| any other branch | `pnpm types && pnpm check` | `pnpm db:migrate:preview && pnpm preview`       |

A failing `pnpm check` stops the deploy. The Playwright tests don't run in Builds (no browser
there), so run them locally.

## Setting it up

1. Put Cloudflare Access in front of the Worker **before the first deploy** (see
   [cloudflare.md](cloudflare.md)). The Worker trusts Access and has no login of its own.
2. In the dashboard: **Workers & Pages → Create → Import a repository**, connect GitHub, and
   pick this repo. Name the Worker `quest-journal` (it must match `cloudflare.config.ts`).
3. Set the commands from the table above: the deploy command for production, and the
   non-production branch deploy command for previews.

The first deploy creates the `quest-journal` D1 database ([scripts/d1.mjs](../scripts/d1.mjs)
looks it up by name and creates it if it's missing), applies migrations, then deploys. Keep
migrations additive: they run before the new code is live, while the old code still serves.

## Git hooks

[lefthook.yml](../lefthook.yml) formats and lints staged files on commit. Install once per
clone with `pnpm exec lefthook install`.
