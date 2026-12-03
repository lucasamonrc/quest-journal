# Conventions

Read [architecture.md](architecture.md) for where code goes.

## API

- Every operation gets a `createRoute` definition with Zod schemas and a stable
  `operationId`. The `operationId` becomes the SDK method and MCP tool name.
- The OpenAPI 3.1 doc is served at `/api/openapi.json`, with docs at `/api/docs`.
- Return errors as `application/problem+json`. GET never writes.
- Every query is scoped to `c.var.owner`, the identity from Access.

## Data

- To-do text and notes are stored as Markdown. The editor converts at the edges.
- A week is identified by its Sunday as `YYYY-MM-DD`, always in UTC. Use
  [src/domain/week.ts](../src/domain/week.ts) and don't hand-roll date math.
- Order to-dos with fractional keys ([src/domain/ordering.ts](../src/domain/ordering.ts)).
  A reorder touches one row.
- Schema change: edit [src/data/schema.ts](../src/data/schema.ts), run `pnpm db:generate`,
  then `pnpm db:migrate:local`.

## TypeScript

- Binding types come from the generated `Env` in `.cloudflare/types`. Don't hand-write them.
- Use `import type` for type-only imports. No `any`.

## UI

Tailwind v4 only, following the engineered-document principles (DESIGN.md §6). The tokens
are in [src/styles.css](../src/styles.css). Use regular and medium weights, 1px rules, and
one accent color. Mono is only for real metadata.
