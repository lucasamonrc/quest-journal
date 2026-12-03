import { ulid } from "ulid";
import type { Db } from "../data/client";
import type { Section, TodoRow } from "../data/schema";
import * as todosData from "../data/todos";
import { positionAfterLast, positionBetween } from "../domain/ordering";
import { AppError, notFound } from "./errors";
import { requirePage } from "./pages";
import { type TodoView, toTodoView } from "./views";

async function requireOwned(db: Db, owner: string, id: string) {
  const row = await todosData.findOwnedTodo(db, owner, id);
  if (!row) throw notFound(`To-do ${id}`);
  return row;
}

async function view(db: Db, owner: string, id: string): Promise<TodoView> {
  const { todo, date } = await requireOwned(db, owner, id);
  const movedTo = todo.movedAt ? await todosData.findMovedToDate(db, todo.id) : null;
  return toTodoView(todo, date, movedTo);
}

function assertMutable(todo: TodoRow) {
  if (todo.movedAt) {
    throw new AppError(
      409,
      "To-do was moved",
      "This to-do was moved to a later page. Edit the copy on that page instead.",
    );
  }
}

/** A neighbour must be a to-do on the same page, in the target section. */
async function requireNeighbour(
  db: Db,
  pageId: string,
  section: Section,
  id: string,
  field: string,
) {
  const row = await todosData.findTodo(db, id);
  if (!row || row.pageId !== pageId || row.section !== section) {
    throw new AppError(
      422,
      "Invalid position",
      `\`${field}\` must be a to-do in the ${section} section of the same page.`,
    );
  }
  return row;
}

async function resolvePosition(
  db: Db,
  pageId: string,
  section: Section,
  opts: { before?: string; after?: string; self?: string },
): Promise<string> {
  if (opts.self && (opts.before === opts.self || opts.after === opts.self)) {
    throw new AppError(422, "Invalid position", "A to-do cannot be positioned relative to itself.");
  }
  const after = opts.after
    ? await requireNeighbour(db, pageId, section, opts.after, "after")
    : null;
  const before = opts.before
    ? await requireNeighbour(db, pageId, section, opts.before, "before")
    : null;

  if (after && before) {
    if (after.position >= before.position) {
      throw new AppError(422, "Invalid position", "`after` must come before `before`.");
    }
    return positionBetween(after.position, before.position);
  }
  if (after) {
    const next = await todosData.siblingPosition(db, after, "next", opts.self);
    return positionBetween(after.position, next);
  }
  if (before) {
    const prev = await todosData.siblingPosition(db, before, "prev", opts.self);
    return positionBetween(prev, before.position);
  }
  return positionAfterLast(await todosData.lastPosition(db, pageId, section, opts.self));
}

export async function createTodo(
  db: Db,
  owner: string,
  date: string,
  input: { section: Section; text: string; after?: string },
  now: Date,
): Promise<TodoView> {
  const page = await requirePage(db, owner, date);
  const position = await resolvePosition(db, page.id, input.section, { after: input.after });
  const ts = now.toISOString();
  const id = ulid();
  await todosData.insertTodo(db, {
    id,
    pageId: page.id,
    section: input.section,
    textMd: input.text,
    position,
    createdAt: ts,
    updatedAt: ts,
  });
  return view(db, owner, id);
}

export function getTodo(db: Db, owner: string, id: string): Promise<TodoView> {
  return view(db, owner, id);
}

export async function updateTodo(
  db: Db,
  owner: string,
  id: string,
  input: { text?: string; completed?: boolean },
  now: Date,
): Promise<TodoView> {
  const { todo } = await requireOwned(db, owner, id);
  assertMutable(todo);
  const ts = now.toISOString();
  // Re-checking keeps the original completion time.
  const completedAt =
    input.completed === undefined
      ? todo.completedAt
      : input.completed
        ? (todo.completedAt ?? ts)
        : null;
  await todosData.updateTodoRow(db, id, {
    textMd: input.text ?? todo.textMd,
    completedAt,
    updatedAt: ts,
  });
  return view(db, owner, id);
}

export async function moveTodo(
  db: Db,
  owner: string,
  id: string,
  input: { section?: Section; before?: string; after?: string },
  now: Date,
): Promise<TodoView> {
  const { todo } = await requireOwned(db, owner, id);
  assertMutable(todo);
  const section = input.section ?? todo.section;
  const position = await resolvePosition(db, todo.pageId, section, { ...input, self: id });
  await todosData.updateTodoRow(db, id, { section, position, updatedAt: now.toISOString() });
  return view(db, owner, id);
}

export async function deleteTodo(db: Db, owner: string, id: string): Promise<void> {
  await requireOwned(db, owner, id);
  await todosData.deleteTodoRow(db, id);
}
