import { env, exports } from "cloudflare:workers";
import { weekStartUTC } from "../../src/domain/week";

let ownerSeq = 0;

/** A fresh owner per test keeps tests isolated without resetting the database. */
export const newOwner = () => `user-${Date.now()}-${++ownerSeq}@test.dev`;

export interface CallOptions {
  owner?: string;
  method?: string;
  body?: unknown;
  headers?: Record<string, string>;
}

export async function call(path: string, opts: CallOptions = {}) {
  const headers: Record<string, string> = { ...opts.headers };
  if (opts.owner) headers["Cf-Access-Authenticated-User-Email"] = opts.owner;
  if (opts.body !== undefined) headers["Content-Type"] = "application/json";
  return exports.default.fetch(
    new Request(`https://quest.test/api/v1${path}`, {
      method: opts.method ?? "GET",
      headers,
      body: opts.body === undefined ? undefined : JSON.stringify(opts.body),
      redirect: "manual",
    }),
  );
}

export async function json<T = Record<string, unknown>>(res: Response): Promise<T> {
  return (await res.json()) as T;
}

const DAY = 86_400_000;
export const currentWeek = () => weekStartUTC(new Date());
export const weeksAgo = (n: number) =>
  weekStartUTC(new Date(Date.parse(`${currentWeek()}T00:00:00Z`) - n * 7 * DAY));

export interface SeedTodo {
  section: "priority" | "general";
  text: string;
  position: string;
  done?: boolean;
  carryCount?: number;
}

/** Insert a past page directly (the API only opens the current week). */
export async function seedPage(owner: string, date: string, todos: SeedTodo[] = [], notes = "") {
  const pageId = crypto.randomUUID();
  const ts = `${date}T09:00:00.000Z`;
  const stmts = [
    env.DB.prepare(
      `INSERT INTO pages (id, owner, start_date, notes_md, rev, created_at, updated_at)
       VALUES (?, ?, ?, ?, 0, ?, ?)`,
    ).bind(pageId, owner, date, notes, ts, ts),
    ...todos.map((t) =>
      env.DB.prepare(
        `INSERT INTO todos (id, page_id, section, text_md, position, completed_at, carry_count,
                            created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      ).bind(
        crypto.randomUUID(),
        pageId,
        t.section,
        t.text,
        t.position,
        t.done ? ts : null,
        t.carryCount ?? 0,
        ts,
        ts,
      ),
    ),
  ];
  await env.DB.batch(stmts);
  return pageId;
}

export async function openCurrentPage(owner: string) {
  const res = await call(`/pages/${currentWeek()}`, { owner, method: "PUT" });
  if (res.status !== 201 && res.status !== 200) throw new Error(`PUT failed: ${res.status}`);
  return json<Page>(res);
}

export interface Todo {
  id: string;
  date: string;
  section: "priority" | "general";
  text: string;
  status: "open" | "done" | "moved";
  position: string;
  carryCount: number;
  carriedFromId: string | null;
  movedTo: string | null;
  completedAt: string | null;
}

export interface Page {
  date: string;
  notes: string;
  rev: number;
  priority: Todo[];
  general: Todo[];
}

export interface Problem {
  type: string;
  title: string;
  status: number;
  detail?: string;
  errors?: { path: string; message: string }[];
}
