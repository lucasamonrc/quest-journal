# Architecture

One Worker ([src/server.ts](../src/server.ts)): `/api/*` goes to the Hono backend,
everything else to the TanStack Start UI, and `scheduled` runs the weekly rollover.
Both sides are layered, and each layer only calls the one directly below it.

## Backend: routes → controllers → services → data

| Layer       | Where                                         | Owns                                                                                       | Never                                    |
| ----------- | --------------------------------------------- | ------------------------------------------------------------------------------------------ | ---------------------------------------- |
| Routes      | [src/api/routes](../src/api/routes)           | The OpenAPI contract (`createRoute`: paths, schemas, `operationId`), wired to a controller | Logic, services, or data imports         |
| Controllers | [src/api/controllers](../src/api/controllers) | HTTP: read validated input from the context, call a service, set status and headers        | SQL or data access                       |
| Services    | [src/services](../src/services)               | Business rules: rollover, ordering, the current-week check, ownership, errors (`AppError`) | HTTP or Hono imports                     |
| Data        | [src/data](../src/data)                       | Drizzle schema, queries, and transactions (such as the guarded rollover batch)             | Business decisions or imports from above |

- **Shared foundations:** [src/domain](../src/domain) holds pure helpers (week math, ordering
  keys, status) that any layer may use. [src/api/schemas.ts](../src/api/schemas.ts) holds the
  Zod schemas used by routes.
- **Errors:** services throw `AppError`. [src/api/problem.ts](../src/api/problem.ts) turns it
  into `application/problem+json`. Validation failures become 422 through the router's
  default hook.
- **Cron:** [src/jobs](../src/jobs) is an entry point like a controller and calls services.
- **Enforced by the linter:** `no-restricted-imports` overrides in
  [.oxlintrc.json](../.oxlintrc.json) fail the build when a layer imports from the wrong place.
- **Type-only cycles are fine:** a controller imports its route's type, and the route
  imports the controller.

## UI: routes → components → logic → API client

| Layer      | Where (milestone 3) | Owns                                                                                                                           |
| ---------- | ------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| Routes     | `src/routes`        | TanStack Start file routes: URL params, loaders and prefetching, page composition                                              |
| Components | `src/ui/components` | Presentational React and Tailwind. Props in, events out. No fetching.                                                          |
| Logic      | `src/ui/logic`      | Hooks for state and behavior: TanStack Query queries and mutations, optimistic updates, autosave, keyboard shortcuts           |
| API client | `src/ui/api`        | A typed client generated from `/api/openapi.json` (`openapi-typescript` + `openapi-fetch`). The only place that calls `fetch`. |

Components never import the API client directly. They get data and callbacks from logic
hooks, usually passed down through the route. Pure helpers come from `src/domain`, which
the UI and the backend share.
