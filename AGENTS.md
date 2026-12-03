# AGENTS.md

Quest Journal is a single-user weekly planner on one Cloudflare Worker: Hono API
(`/api/*`), TanStack Start UI, and D1. Tooling: `cf` CLI (not Wrangler), pnpm, oxlint,
oxfmt, Vitest, Playwright.

## Commands

- `pnpm dev`: local dev server
- `pnpm check`: format, lint, typecheck, and tests. Run it before calling a change done.
- `pnpm test:e2e`: Playwright smoke tests
- `pnpm db:migrate:local`: set up the local D1 (once per clone)

## Rules

- Write tests with the change, mostly integration tests. See [docs/testing.md](docs/testing.md).
- Keep to the layers in [docs/architecture.md](docs/architecture.md): backend routes → controllers →
  services → data; UI routes → components → logic → API client.
- Every API route has an OpenAPI schema and a stable `operationId`. GET never writes.
- Don't deploy, apply remote migrations, or change Access unless asked.
- Never commit secrets (`.dev.vars*`, `.env*`, tokens).

## More docs

Specialized topics are indexed in [docs/README.md](docs/README.md). Read the relevant one
before working in that area.
