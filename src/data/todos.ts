import { and, asc, desc, eq, gt, isNull, lt, ne } from "drizzle-orm";
import { alias } from "drizzle-orm/sqlite-core";
import type { Db } from "./client";
import { type Section, type TodoRow, pages, todos } from "./schema";

/** All to-dos on a page in display order, with the date each moved original went to. */
export function listTodosWithMovedTo(db: Db, pageId: string) {
  const copy = alias(todos, "copy");
  const copyPage = alias(pages, "copy_page");
  return db
    .select({ todo: todos, movedTo: copyPage.startDate })
    .from(todos)
    .leftJoin(copy, eq(copy.carriedFromId, todos.id))
    .leftJoin(copyPage, eq(copyPage.id, copy.pageId))
    .where(eq(todos.pageId, pageId))
    .orderBy(asc(todos.position), asc(todos.id));
}

export function listOpenTodos(db: Db, pageId: string) {
  return db.query.todos.findMany({
    where: and(eq(todos.pageId, pageId), isNull(todos.completedAt), isNull(todos.movedAt)),
    orderBy: [asc(todos.position), asc(todos.id)],
  });
}

/** The to-do and its page date, only if the page belongs to `owner`. */
export async function findOwnedTodo(db: Db, owner: string, id: string) {
  const [row] = await db
    .select({ todo: todos, date: pages.startDate })
    .from(todos)
    .innerJoin(pages, eq(pages.id, todos.pageId))
    .where(and(eq(todos.id, id), eq(pages.owner, owner)));
  return row;
}

export function findTodo(db: Db, id: string) {
  return db.query.todos.findFirst({ where: eq(todos.id, id) });
}

/** Date of the page holding the rolled-over copy of `todoId`, if any. */
export async function findMovedToDate(db: Db, todoId: string): Promise<string | null> {
  const [row] = await db
    .select({ date: pages.startDate })
    .from(todos)
    .innerJoin(pages, eq(pages.id, todos.pageId))
    .where(eq(todos.carriedFromId, todoId));
  return row?.date ?? null;
}

export async function lastPosition(
  db: Db,
  pageId: string,
  section: Section,
  excludeId?: string,
): Promise<string | null> {
  const row = await db.query.todos.findFirst({
    columns: { position: true },
    where: and(
      eq(todos.pageId, pageId),
      eq(todos.section, section),
      excludeId ? ne(todos.id, excludeId) : undefined,
    ),
    orderBy: desc(todos.position),
  });
  return row?.position ?? null;
}

/** Position of the neighbour right after (`next`) or before (`prev`) `ref` in its section. */
export async function siblingPosition(
  db: Db,
  ref: TodoRow,
  direction: "next" | "prev",
  excludeId?: string,
): Promise<string | null> {
  const row = await db.query.todos.findFirst({
    columns: { position: true },
    where: and(
      eq(todos.pageId, ref.pageId),
      eq(todos.section, ref.section),
      direction === "next" ? gt(todos.position, ref.position) : lt(todos.position, ref.position),
      excludeId ? ne(todos.id, excludeId) : undefined,
    ),
    orderBy: direction === "next" ? asc(todos.position) : desc(todos.position),
  });
  return row?.position ?? null;
}

export async function insertTodo(db: Db, row: typeof todos.$inferInsert) {
  await db.insert(todos).values(row);
}

export async function updateTodoRow(
  db: Db,
  id: string,
  patch: Partial<Pick<TodoRow, "textMd" | "completedAt" | "section" | "position" | "updatedAt">>,
) {
  await db.update(todos).set(patch).where(eq(todos.id, id));
}

export async function deleteTodoRow(db: Db, id: string) {
  await db.delete(todos).where(eq(todos.id, id));
}
