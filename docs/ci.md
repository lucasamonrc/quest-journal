# CI and deploys

GitHub Actions runs [.github/workflows/ci.yml](../.github/workflows/ci.yml):

| Job      | Runs on                 | Does                                                                           |
| -------- | ----------------------- | ------------------------------------------------------------------------------ |
| `check`  | every push to main, PRs | `pnpm types`, then `pnpm check` (format, lint, typecheck, unit + integration)  |
| `e2e`    | every push to main, PRs | Playwright smoke and axe tests against a local `cf dev` with migrated local D1 |
| `deploy` | pushes to main          | `pnpm db:migrate:remote`, then `cf deploy`, after `check` and `e2e` pass       |

## Setting up deploys

1. In the Cloudflare dashboard, create an API token with **Workers Scripts: Edit** and
   **D1: Edit** on your account.
2. In the GitHub repo, under **Settings → Secrets and variables → Actions**:
   - secret `CLOUDFLARE_API_TOKEN`: the token
   - variable `CLOUDFLARE_ACCOUNT_ID`: your account ID
   - variable `PRODUCTION_URL` (optional): shown on the deployment, e.g. the workers.dev URL
3. Under **Settings → Environments**, create `production`. To approve each deploy by hand,
   add yourself as a required reviewer and limit it to the `main` branch.
4. Put Cloudflare Access in front of the Worker **before the first deploy** (see
   [cloudflare.md](cloudflare.md)). The Worker trusts Access and has no login of its own.

Until `CLOUDFLARE_ACCOUNT_ID` is set, the `deploy` job is skipped and CI only checks.

The first deploy creates the `quest-journal` D1 database ([scripts/d1.mjs](../scripts/d1.mjs)
looks it up by name and creates it if it's missing), applies migrations, then deploys. Keep
migrations additive: they run before the new code is live, while the old code still serves.

## Git hooks

[lefthook.yml](../lefthook.yml) formats and lints staged files on commit. Install once per
clone with `pnpm exec lefthook install`. CI re-checks everything and never auto-commits.
