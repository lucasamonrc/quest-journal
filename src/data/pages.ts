import { and, desc, eq, lt, sql } from "drizzle-orm";
import type { Db } from "./client";
import { type PageRow, type TodoRow, pages, todos } from "./schema";

export function findPage(db: Db, owner: string, date: string) {
  return db.query.pages.findFirst({
    where: and(eq(pages.owner, owner), eq(pages.startDate, date)),
  });
}

export function findLatestPageBefore(db: Db, owner: string, date: string) {
  return db.query.pages.findFirst({
    where: and(eq(pages.owner, owner), lt(pages.startDate, date)),
    orderBy: desc(pages.startDate),
  });
}

/** Newest first. Fetches `limit + 1` rows so callers can tell whether more exist. */
export function listPageRows(db: Db, owner: string, limit: number, beforeDate?: string) {
  return db
    .select({ id: pages.id, date: pages.startDate })
    .from(pages)
    .where(
      beforeDate
        ? and(eq(pages.owner, owner), lt(pages.startDate, beforeDate))
        : eq(pages.owner, owner),
    )
    .orderBy(desc(pages.startDate))
    .limit(limit + 1);
}

export function countTodosBySection(db: Db, pageIds: string[]) {
  return db
    .select({
      pageId: todos.pageId,
      section: todos.section,
      open: sql<number>`sum(${todos.completedAt} IS NULL AND ${todos.movedAt} IS NULL)`,
      done: sql<number>`sum(${todos.completedAt} IS NOT NULL)`,
      moved: sql<number>`sum(${todos.movedAt} IS NOT NULL)`,
    })
    .from(todos)
    .where(
      sql`${todos.pageId} IN (${sql.join(
        pageIds.map((id) => sql`${id}`),
        sql`, `,
      )})`,
    )
    .groupBy(todos.pageId, todos.section);
}

/** Returns false when `expectedRev` no longer matches (lost-update protection). */
export async function updatePageNotes(
  db: Db,
  pageId: string,
  notes: string,
  expectedRev: number | null,
  ts: string,
): Promise<boolean> {
  const updated = await db
    .update(pages)
    .set({ notesMd: notes, rev: sql`${pages.rev} + 1`, updatedAt: ts })
    .where(
      expectedRev === null
        ? eq(pages.id, pageId)
        : and(eq(pages.id, pageId), eq(pages.rev, expectedRev)),
    )
    .returning({ rev: pages.rev });
  return updated.length > 0;
}

export async function listOwners(db: Db): Promise<string[]> {
  const rows = await db.selectDistinct({ owner: pages.owner }).from(pages);
  return rows.map((r) => r.owner);
}

export interface NewPageWithCarry {
  page: Pick<PageRow, "id" | "owner" | "startDate">;
  carry: { newId: string; from: TodoRow }[];
  ts: string;
}

/**
 * Inserts the page and moves the given to-dos onto it in one D1 batch (a single transaction).
 * Every write is guarded by "the page row for (owner, date) is the one inserted here", so
 * concurrent callers race safely: exactly one wins, the rest are no-ops.
 * Returns whether this call created the page.
 */
export async function createPageWithCarry(db: Db, input: NewPageWithCarry): Promise<boolean> {
  const d1 = db.$client;
  const { page, carry, ts } = input;
  const won = `(SELECT id FROM pages WHERE owner = ? AND start_date = ?) = ?`;
  const guard = [page.owner, page.startDate, page.id] as const;
  const stillOpen = `EXISTS (SELECT 1 FROM todos WHERE id = ? AND completed_at IS NULL AND moved_at IS NULL)`;

  const statements: D1PreparedStatement[] = [
    d1
      .prepare(
        `INSERT INTO pages (id, owner, start_date, notes_md, rev, created_at, updated_at)
         VALUES (?, ?, ?, '', 0, ?, ?) ON CONFLICT (owner, start_date) DO NOTHING`,
      )
      .bind(page.id, page.owner, page.startDate, ts, ts),
  ];
  for (const { newId, from } of carry) {
    statements.push(
      d1
        .prepare(
          `INSERT INTO todos (id, page_id, section, text_md, position, completed_at, carry_count,
                              carried_from_id, moved_at, created_at, updated_at)
           SELECT ?, ?, ?, ?, ?, NULL, ?, ?, NULL, ?, ?
           WHERE ${won} AND ${stillOpen}`,
        )
        .bind(
          newId,
          page.id,
          from.section,
          from.textMd,
          from.position,
          from.carryCount + 1,
          from.id,
          ts,
          ts,
          ...guard,
          from.id,
        ),
      d1
        .prepare(
          `UPDATE todos SET moved_at = ?, updated_at = ?
           WHERE id = ? AND completed_at IS NULL AND moved_at IS NULL AND ${won}`,
        )
        .bind(ts, ts, from.id, ...guard),
    );
  }

  const [insertPage] = await d1.batch(statements);
  return (insertPage?.meta.changes ?? 0) === 1;
}
