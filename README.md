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

Production is `quest.lucasacastro.com`. Cloudflare Workers Builds is connected to this repo:
pushes to `main` deploy to production, and other branches get previews. There's no separate CI,
so run `pnpm check` and `pnpm test:e2e` before pushing. Put Cloudflare Access in front of the
Worker first. See [docs/ci.md](docs/ci.md) and [docs/cloudflare.md](docs/cloudflare.md).

## Docs

[docs/DESIGN.md](docs/DESIGN.md) covers the product and decisions, and
[docs/README.md](docs/README.md) indexes the rest. [AGENTS.md](AGENTS.md) is the short guide
for coding agents.
