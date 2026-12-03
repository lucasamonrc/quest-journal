# Quest Journal — design and breakdown

Status: draft v2 · 2026-11-23

A single-user weekly planner. **The page is the only entity.** Each week is one page,
and a page has three sections of content:

1. **Priority** to-dos
2. **General** to-dos
3. **Notes**: freeform rich text

Every Sunday (UTC) a new page opens. Unfinished to-dos move onto it and carry a count of
how many times they've moved. Notes start blank on every new page.

---

## 1. Product model

| Concept  | Definition                                                                                                                                    |
| -------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| Page     | One week, identified by its Sunday in UTC, `YYYY-MM-DD` (e.g. `2026-11-22`). It covers Sunday 00:00 UTC up to the following Sunday 00:00 UTC. |
| To-do    | A line item on a page. It has a section (`priority` \| `general`), inline rich text, a done state, and a manual order.                        |
| Notes    | A Markdown field on the page itself, not a separate record. It starts empty on each new page.                                                 |
| Rollover | Opens the new page and moves every unfinished to-do from the previous page onto it.                                                           |

### Rollover: "move" in practice

On paper, migrating a task means rewriting it on the new page and marking the old line
`→`. The old page still shows it was left undone. The app works the same way:

- Each unfinished to-do gets a **new row on the new page**, in the same section and order,
  with `carry_count + 1` and a link back to the original (`carried_from_id`).
- The original stays on the old page, marked as **moved**. It shows struck through in the
  muted color with `→ 29 Nov`. Moved originals no longer count as open and can't be
  checked off.
- In the UI and the API this reads as a move: there's one live copy of the task, on the
  current page. Past pages stay an accurate record of what happened that week.
- Counter: new to-dos start at `0`. Each rollover adds one, and the UI shows `↻ 2` when the
  count is above zero.

Why not delete the original? Your past pages would then look as if you had finished
everything, and the carry count would be the only trace of the history.

### Mechanics

- **Idempotent.** A unique `(owner, start_date)` key means each page can be created only
  once.
- **Cron Trigger** `0 0 * * SUN` (UTC) creates the new page. Because Cron Triggers run in
  UTC, no time-zone math is needed.
- **Fallback:** if the cron run was missed, the app creates the page the first time it
  loads (see the `PUT` in §4).
- **Gaps:** after a skipped stretch, only the current page is created, copying from the
  most recent existing page. No empty pages are filled in.
- **Past pages stay editable.** Edits stay on that page and don't affect copies.

---

## 2. Architecture

```
          ┌──────── Cloudflare Access (quest-journal.<subdomain>.workers.dev) ────────┐
browser ─▶│  quest-journal Worker                                                    │
agents  ─▶│   ├─ /api/*   → Hono (OpenAPI, JSON) ───────▶ D1 (quest_journal)         │
(service  │   └─ /*       → TanStack Start (SSR + Workers Static Assets)             │
 token)   │   scheduled() → rollover (cron, Sundays 00:00 UTC)                       │
          └──────────────────────────────────────────────────────────────────────────┘
```

**One Worker, one deploy, one Access application.** A custom Worker entry sends `/api/*`
to Hono and everything else to TanStack Start, and it exports `scheduled` for the cron.
The API code (`src/api`) never imports UI code, so it can move to its own Worker later.

| Concern    | Choice                                                                   | Why                                                                                                |
| ---------- | ------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------- |
| Runtime    | Workers + Static Assets, served on `workers.dev`                         | Custom domain postponed (see §10).                                                                 |
| CLI        | `cf` (Cloudflare CLI, replaces Wrangler)                                 | Requested.                                                                                         |
| Database   | D1 + Drizzle (`drizzle-kit` generates SQL migrations, applied with `cf`) | Relational data, typed queries, small.                                                             |
| API        | Hono + `@hono/zod-openapi`, OpenAPI 3.1                                  | Validation, types, and the spec all come from the Zod schemas.                                     |
| API docs   | `/api/openapi.json` + Scalar at `/api/docs`                              | Source for an SDK or MCP server.                                                                   |
| Frontend   | TanStack Start (React) + Router + Query                                  | Requested. Query handles optimistic updates.                                                       |
| API client | `openapi-typescript` + `openapi-fetch`, generated                        | The UI uses the same contract as outside callers.                                                  |
| Styling    | **Tailwind v4 only.** No component library.                              | Visual direction follows the engineered-document principles (§6).                                  |
| Editor     | Tiptap (ProseMirror) + `@tiptap/markdown`                                | Notion/Docs-style Markdown shortcuts as you type, a bubble menu on selection, and paste from Docs. |
| Auth       | Cloudflare Access + JWT verification (`jose`) in the Worker              | Access protects the site, and the Worker checks the token as a second layer.                       |
| Tests      | Vitest + `@cloudflare/vitest-pool-workers`                               | Tests run against real D1.                                                                         |

Without a component library, interactive pieces use native elements (`<input
type="checkbox">`, `<button>`, `<dialog>`) styled with Tailwind. A small headless
dependency is added only if a widget really needs one (for example, drag-to-reorder:
`@dnd-kit`).

### Content format

To-do text and notes are stored as **Markdown strings**. Agents and SDKs never need to
know about Tiptap. The editor converts Markdown in and out at the edges.

---

## 3. Data model (D1)

```sql
CREATE TABLE pages (
  id          TEXT PRIMARY KEY,           -- ulid
  owner       TEXT NOT NULL,              -- Access identity (email)
  start_date  TEXT NOT NULL,              -- 'YYYY-MM-DD', a Sunday (UTC)
  notes_md    TEXT NOT NULL DEFAULT '',   -- reset (empty) on every new page
  rev         INTEGER NOT NULL DEFAULT 0, -- bumps on notes edits; drives ETag
  created_at  TEXT NOT NULL,
  updated_at  TEXT NOT NULL,
  UNIQUE (owner, start_date)
);

CREATE TABLE todos (
  id               TEXT PRIMARY KEY,      -- ulid
  page_id          TEXT NOT NULL REFERENCES pages(id) ON DELETE CASCADE,
  section          TEXT NOT NULL CHECK (section IN ('priority','general')),
  text_md          TEXT NOT NULL,
  position         TEXT NOT NULL,         -- fractional index
  completed_at     TEXT,                  -- NULL = open
  carry_count      INTEGER NOT NULL DEFAULT 0,
  carried_from_id  TEXT REFERENCES todos(id) ON DELETE SET NULL,
  moved_at         TEXT,                  -- set on the original when rolled over
  created_at       TEXT NOT NULL,
  updated_at       TEXT NOT NULL
);
CREATE INDEX todos_page_section_pos ON todos (page_id, section, position);
```

A to-do's status comes from these columns: `open` (neither timestamp set), `done`
(`completed_at` set), or `moved` (`moved_at` set). The API exposes it as a single
`status` field.

---

## 4. REST API

Base `/api/v1`. JSON only. Errors use `application/problem+json` (RFC 9457). Lists
use cursor pagination (`{ data, nextCursor }`). Every operation has a stable `operationId`.

**Pages**

| Method | Path             | operationId      | Notes                                                                                                                                                                                                             |
| ------ | ---------------- | ---------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| GET    | `/pages`         | `listPages`      | Newest first. Returns summaries: date and open/done/moved counts per section.                                                                                                                                     |
| GET    | `/pages/current` | `getCurrentPage` | `303 See Other` → `/pages/{date}`. Never writes.                                                                                                                                                                  |
| GET    | `/pages/{date}`  | `getPage`        | The full page: `{ date, priority: Todo[], general: Todo[], notes, rev, … }` + `ETag`. 404 if it doesn't exist.                                                                                                    |
| PUT    | `/pages/{date}`  | `ensurePage`     | Idempotent create with rollover. `201` when created, `200` when it already existed. `422` if the date isn't a Sunday, or isn't the current week (past weeks are never back-filled, future weeks don't exist yet). |
| PATCH  | `/pages/{date}`  | `updatePage`     | `{ notes }`. `If-Match` is optional. A stale value returns `412`.                                                                                                                                                 |

**To-dos** (nested under the page for creation; addressed by id afterward)

| Method | Path                  | operationId  | Notes                                                                               |
| ------ | --------------------- | ------------ | ----------------------------------------------------------------------------------- |
| POST   | `/pages/{date}/todos` | `createTodo` | `{ section, text, after? }` → `201` + `Location`.                                   |
| GET    | `/todos/{id}`         | `getTodo`    |                                                                                     |
| PATCH  | `/todos/{id}`         | `updateTodo` | `{ text?, completed? }`. Returns `409` if the to-do was moved.                      |
| POST   | `/todos/{id}/move`    | `moveTodo`   | `{ section?, before?, after? }`, to reorder or switch section within the same page. |
| DELETE | `/todos/{id}`         | `deleteTodo` | `204`.                                                                              |

**Other:** `GET /me` (Access identity), `/openapi.json`, `/docs`.

The UI loads a page in two steps: `GET /pages/current` returns the date, then
`PUT /pages/{date}` makes sure the page exists. The PUT is a no-op when it already does,
so no GET ever writes. Agents use the same two calls.

Agent auth: an Access service token (`CF-Access-Client-Id` / `CF-Access-Client-Secret`).
The spec declares it as an `apiKey` security scheme.

---

## 5. Editor behavior

- **To-do text (single line, inline):** bold, italic, strikethrough, inline code, links
  (pasted URLs become links automatically). `Enter` saves and starts a new to-do below.
  `Backspace` on an empty to-do deletes it.
- **Notes (blocks):** paragraphs, nested bullet and numbered lists, H2–H3, quote, code
  block, divider, plus the inline marks above. Markdown shortcuts as you type, and a
  bubble menu appears when text is selected.
- **Saving:** debounced autosave (about 600 ms after typing stops, and on blur). A mono
  `Saved · 11:42` shows in the section header. Notes send `If-Match`. On a `412`, the UI
  shows "Changed elsewhere — reload / keep mine".

---

## 6. Interface — engineered-document principles, Tailwind only

**Emphasis:** quiet personal/editorial, with a small amount of engineering manual. It
should feel like a well-typeset logbook. References: Alexander Obenauer and Paco (narrow
personal index), Making Software (caption discipline), Departure Mono (one signature).

| Element      | Decision                                                                                                                                                                                                                                                                          |
| ------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Type         | A readable sans for content at 15–16px (e.g. Inter or IBM Plex Sans, self-hosted). A mono font only for real metadata: dates, `↻ 2`, `→ 29 Nov`, save state.                                                                                                                      |
| Hierarchy    | Regular/medium weights. Section headers are sentence case, medium weight, at text size, with a hairline above.                                                                                                                                                                    |
| Palette      | Tailwind v4 `@theme` tokens: `paper #FBFAF6`, `ink` (near-black), `ink-muted`, `rule` (ink at about 12%), `accent` cobalt `#0047AB`. Dark mode uses a blue-black canvas around `oklch(0.20 0.008 260)`. Success/error colors stay semantic. All text roles pass WCAG AA contrast. |
| Geometry     | 1px rules, 0–2px radii, no cards.                                                                                                                                                                                                                                                 |
| Layout       | Desktop: a narrow left **index** of pages (mono dates and an open count), plus a centered page column about 680px wide. Mobile: the index becomes a top switcher with previous/next buttons.                                                                                      |
| Page anatomy | Header `22 – 28 Nov 2026` with a small "current" marker. Then three numbered sections, **1 Priority**, **2 General**, **3 Notes** (the numbers are a real order), separated by rules.                                                                                             |
| Signature    | The ledger marks: `↻ n` on carried to-dos, and moved originals on past pages struck through with `→ date`. Both show real history.                                                                                                                                                |
| Illustration | One original hairline drawing for an empty page: a folded paper map with a dotted route. Nothing else decorative.                                                                                                                                                                 |
| Interaction  | Instant optimistic toggles. Done items stay in place, struck through, until reload. Optional keyboard shortcuts: `n` new, `j/k` move, `x` toggle, `[` `]` previous/next page, `?` help. Mouse and touch always work too. Visible focus rings; reduced-motion support.             |
| States       | Empty page, loading skeleton at real row height, inline save error with retry, and past pages shown in a quieter style (still editable).                                                                                                                                          |

---

## 7. Auth and security

Quest Journal has one user, so auth is just a gate in front of the app.

- **Access blocks everyone else at the edge.** A dedicated "Quest Journal" Access app covers
  `quest-journal.…workers.dev` and `*-quest-journal.…workers.dev` (previews) and allows only
  you (setup in [cloudflare.md](cloudflare.md)).
- **The Worker trusts Access.** It doesn't verify JWTs. Deployed Workers act as a single
  configured `OWNER`. Locally (`ENVIRONMENT` `development` or `test`), the Access email
  header may override the owner so tests stay isolated.
- **Scripts and agents use an Access service token** (`CF-Access-Client-Id` /
  `CF-Access-Client-Secret`) allowed by a Service Auth policy, or `cloudflared access login`.
- UI and API are same-origin, so there's no CORS. Requests are JSON only.

---

## 8. Repository layout

The code is layered on both sides. The backend runs routes → controllers → services → data,
and the UI runs routes → components → logic → API client. See
[architecture.md](architecture.md) for the folders and the rules each layer follows.

---

## 9. Milestones

| #   | Milestone       | Done when                                                                                                                                            |
| --- | --------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| 0   | Scaffold        | `cf` installed and logged in to the individual account. Start renders on Workers. Hono answers `/api/v1/me`. D1 created. Typecheck + tests in CI.    |
| 1   | Domain + API    | Schema/migrations, pages/todos routes, rollover + cron. Tests for Sunday math, idempotency, gaps, and the carry counter. Spec served at `/api/docs`. |
| 2   | Auth            | Access covers workers.dev (already true). Single-owner identity. CI service token + Service Auth policy; a deployed preview reached with `curl`.     |
| 3   | UI shell        | Tailwind theme tokens, index + page layout, navigation, empty/loading/error states.                                                                  |
| 4   | To-dos          | Add/edit/toggle/delete/reorder, inline Tiptap editor, ledger marks.                                                                                  |
| 5   | Notes           | Block Tiptap editor, autosave, conflict handling.                                                                                                    |
| 6   | Polish + deploy | Keyboard help, a11y/contrast pass, mobile, illustration. Production deploy.                                                                          |
| 7   | Agents          | Agents read the OpenAPI spec and call the API through a personal skill, authenticated with the owner's Access session. No SDK or MCP server for now. |

---

## 10. Decisions log

| #   | Question               | Decision                                                                                                                                                             |
| --- | ---------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Time zone for "Sunday" | **UTC.**                                                                                                                                                             |
| 2   | What is an entity      | **The page only.** To-dos and notes are page content. Notes reset each week.                                                                                         |
| 3   | Carry-over             | **Move** for the user (one live copy, `carry_count`). The original stays on the old page as `moved`.                                                                 |
| 4   | Hostname               | **`workers.dev` behind Access** for now. A Workers custom domain on a zone you own is an option at no cost.                                                          |
| 5   | Side-effect-free GET   | `GET /pages/current` → 303. Creation happens through an idempotent `PUT`.                                                                                            |
| 6   | Component library      | **Dropped Kumo.** Tailwind v4 + native elements.                                                                                                                     |
| 7   | Auth                   | **Access only.** One user, so no JWT verification or identity mapping in the Worker. Deployed Workers act as a single `OWNER`.                                       |
| 8   | CI                     | **GitHub Actions.** Every push and PR runs `pnpm check` and the Playwright smoke tests. Pushes to main migrate D1 and deploy, gated by the `production` environment. |
