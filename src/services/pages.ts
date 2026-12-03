import { ulid } from "ulid";
import type { Db } from "../data/client";
import * as pagesData from "../data/pages";
import * as todosData from "../data/todos";
import { isWeekStart, weekStartUTC } from "../domain/week";
import { AppError, notFound } from "./errors";
import { type TodoView, toTodoView } from "./views";

export interface PageView {
  date: string;
  notes: string;
  rev: number;
  priority: TodoView[];
  general: TodoView[];
  createdAt: string;
  updatedAt: string;
}

interface SectionCounts {
  open: number;
  done: number;
  moved: number;
}

const emptyCounts = (): SectionCounts => ({ open: 0, done: 0, moved: 0 });

export interface PageSummary {
  date: string;
  priority: SectionCounts;
  general: SectionCounts;
}

function assertWeekStart(date: string) {
  if (!isWeekStart(date)) {
    throw new AppError(422, "Invalid week", `${date} is not a Sunday in YYYY-MM-DD form.`);
  }
}

export async function requirePage(db: Db, owner: string, date: string) {
  assertWeekStart(date);
  const page = await pagesData.findPage(db, owner, date);
  if (!page) throw notFound(`Page ${date}`);
  return page;
}

export async function getPage(db: Db, owner: string, date: string): Promise<PageView> {
  const page = await requirePage(db, owner, date);
  const rows = await todosData.listTodosWithMovedTo(db, page.id);
  const views = rows.map((r) => toTodoView(r.todo, page.startDate, r.movedTo));
  return {
    date: page.startDate,
    notes: page.notesMd,
    rev: page.rev,
    priority: views.filter((t) => t.section === "priority"),
    general: views.filter((t) => t.section === "general"),
    createdAt: page.createdAt,
    updatedAt: page.updatedAt,
  };
}

/**
 * Idempotently open the page for `date`, moving unfinished to-dos from the most recent earlier
 * page onto it (docs/DESIGN.md §1). Only the current week can be opened: past weeks are never
 * back-filled and future weeks don't exist yet.
 */
export async function ensurePage(
  db: Db,
  owner: string,
  date: string,
  now: Date,
): Promise<{ created: boolean }> {
  assertWeekStart(date);
  if (await pagesData.findPage(db, owner, date)) return { created: false };

  const current = weekStartUTC(now);
  if (date !== current) {
    throw new AppError(
      422,
      "Week not openable",
      date > current
        ? `${date} is in the future. The current week starts ${current}.`
        : `${date} is in the past. Only the current week (${current}) can be opened.`,
    );
  }

  const source = await pagesData.findLatestPageBefore(db, owner, date);
  const open = source ? await todosData.listOpenTodos(db, source.id) : [];
  const created = await pagesData.createPageWithCarry(db, {
    page: { id: ulid(), owner, startDate: date },
    carry: open.map((from) => ({ newId: ulid(), from })),
    ts: now.toISOString(),
  });
  return { created };
}

export async function listPages(
  db: Db,
  owner: string,
  opts: { limit: number; cursor?: string },
): Promise<{ data: PageSummary[]; nextCursor: string | null }> {
  const rows = await pagesData.listPageRows(db, owner, opts.limit, opts.cursor);
  const pageRows = rows.slice(0, opts.limit);
  const nextCursor = rows.length > opts.limit ? (pageRows.at(-1)?.date ?? null) : null;
  if (pageRows.length === 0) return { data: [], nextCursor };

  const counts = await pagesData.countTodosBySection(
    db,
    pageRows.map((p) => p.id),
  );
  const data = pageRows.map((p) => {
    const summary: PageSummary = { date: p.date, priority: emptyCounts(), general: emptyCounts() };
    for (const row of counts.filter((r) => r.pageId === p.id)) {
      summary[row.section] = { open: row.open ?? 0, done: row.done ?? 0, moved: row.moved ?? 0 };
    }
    return summary;
  });
  return { data, nextCursor };
}

export async function updateNotes(
  db: Db,
  owner: string,
  date: string,
  notes: string,
  expectedRev: number | null,
  now: Date,
): Promise<PageView> {
  const page = await requirePage(db, owner, date);
  const ok = await pagesData.updatePageNotes(db, page.id, notes, expectedRev, now.toISOString());
  if (!ok) {
    throw new AppError(
      412,
      "Precondition failed",
      `Notes changed since revision ${expectedRev}. Reload and try again.`,
    );
  }
  return getPage(db, owner, date);
}

/**
 * Sunday 00:00 UTC cron: open the new week for every owner that has used the app.
 * Safe to re-run. First-time users get their first page from `PUT /pages/{date}`.
 */
export async function runWeeklyRollover(db: Db, at: Date) {
  const date = weekStartUTC(at);
  const owners = await pagesData.listOwners(db);
  let created = 0;
  for (const owner of owners) {
    // Sequential on purpose: one owner's rollover failing shouldn't race the others.
    // oxlint-disable-next-line no-await-in-loop
    if ((await ensurePage(db, owner, date, at)).created) created++;
  }
  return { date, owners: owners.length, created };
}
