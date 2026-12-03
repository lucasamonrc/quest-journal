# Quest Journal

A single-user weekly planner. Each week is a page with Priority and General to-dos and free-form
notes. Unfinished to-dos carry over to the next week, and a new page opens every Sunday (UTC).

One Cloudflare Worker serves everything: a Hono API under `/api/*` (OpenAPI spec at
`/api/docs`), a TanStack Start UI, and D1 for storage. Cloudflare Access in front of the Worker
is the only login.

## Run it

Needs Node 24 and pnpm (`corepack enable`).

```bash
pnpm install
pnpm db:migrate:local
pnpm dev
```

- `pnpm check`: format, lint, typecheck, unit and integration tests
- `pnpm test:e2e`: Playwright smoke and accessibility tests (starts `cf dev`)
- `pnpm exec lefthook install`: format and lint on commit

## Deploy

GitHub Actions checks every push and PR, and deploys `main` to your Cloudflare account once the
`CLOUDFLARE_ACCOUNT_ID` variable and `CLOUDFLARE_API_TOKEN` secret are set. Put Cloudflare
Access in front of the Worker first. See [docs/ci.md](docs/ci.md) and
[docs/cloudflare.md](docs/cloudflare.md).

## Docs

[docs/DESIGN.md](docs/DESIGN.md) covers the product and decisions, and
[docs/README.md](docs/README.md) indexes the rest. [AGENTS.md](AGENTS.md) is the short guide
for coding agents.
