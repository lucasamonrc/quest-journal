// Pure page edits used for optimistic updates. No React, no fetching.
import type { Page, Todo } from "../api/client";

export type Section = Todo["section"];
export const SECTIONS: Section[] = ["priority", "general"];

/** Returns the page with `todo` replaced (matched by id), wherever it is. */
export function replaceTodo(page: Page, todo: Todo): Page {
  const swap = (list: Todo[]) => list.map((t) => (t.id === todo.id ? todo : t));
  return { ...page, priority: swap(page.priority), general: swap(page.general) };
}

export function removeTodo(page: Page, id: string): Page {
  const drop = (list: Todo[]) => list.filter((t) => t.id !== id);
  return { ...page, priority: drop(page.priority), general: drop(page.general) };
}

/** Inserts `todo` into its section right after `afterId`, or at the end. */
export function insertTodo(page: Page, todo: Todo, afterId?: string): Page {
  const list = [...page[todo.section]];
  const at = afterId ? list.findIndex((t) => t.id === afterId) + 1 : list.length;
  list.splice(at > 0 ? at : list.length, 0, todo);
  return { ...page, [todo.section]: list };
}

export function findTodo(page: Page, id: string): Todo | undefined {
  return page.priority.find((t) => t.id === id) ?? page.general.find((t) => t.id === id);
}

/**
 * Moves a to-do to `index` in `section` (index counted without the to-do itself).
 * Returns the new page and the neighbours the API needs (`after` / `before`).
 */
export function placeTodo(
  page: Page,
  id: string,
  section: Section,
  index: number,
): { page: Page; after?: string; before?: string } {
  const todo = findTodo(page, id);
  if (!todo) return { page };
  const without = removeTodo(page, id);
  const list = [...without[section]];
  const at = Math.max(0, Math.min(index, list.length));
  list.splice(at, 0, { ...todo, section });
  return {
    page: { ...without, [section]: list },
    after: list[at - 1]?.id,
    before: list[at + 1]?.id,
  };
}

/**
 * Where a keyboard move (`delta` = -1 up, +1 down) takes a to-do. Past the top of General it
 * joins the end of Priority; past the end of Priority it joins the top of General.
 */
export function stepTarget(
  page: Page,
  id: string,
  delta: -1 | 1,
): { section: Section; index: number } | null {
  const todo = findTodo(page, id);
  if (!todo) return null;
  const list = page[todo.section];
  const i = list.findIndex((t) => t.id === id);
  const next = i + delta;
  if (next >= 0 && next < list.length) return { section: todo.section, index: next };
  if (delta === -1 && todo.section === "general") {
    return { section: "priority", index: page.priority.length };
  }
  if (delta === 1 && todo.section === "priority") return { section: "general", index: 0 };
  return null;
}

/** Every to-do in reading order: Priority, then General. */
export const allTodos = (page: Page) => [...page.priority, ...page.general];

/** Sortable ids per section while dragging (moved to-dos aren't draggable). */
export type DragLists = Record<Section, string[]>;

export const dragLists = (page: Page): DragLists => ({
  priority: page.priority.filter((t) => t.status !== "moved").map((t) => t.id),
  general: page.general.filter((t) => t.status !== "moved").map((t) => t.id),
});

const containerOf = (lists: DragLists, id: string): Section | null =>
  id.startsWith("section:")
    ? (id.slice("section:".length) as Section)
    : (SECTIONS.find((s) => lists[s].includes(id)) ?? null);

/**
 * While dragging over another section, the dragged id joins it at the hovered row (or the
 * end, over the section itself), so that section makes room. Within one section the sortable
 * strategy animates on its own, so the lists stay as they are.
 */
export function dragOver(lists: DragLists, activeId: string, overId: string): DragLists {
  const from = containerOf(lists, activeId);
  const to = containerOf(lists, overId);
  if (!from || !to || from === to) return lists;
  const target = lists[to];
  const at = overId.startsWith("section:") ? target.length : target.indexOf(overId);
  return {
    ...lists,
    [from]: lists[from].filter((id) => id !== activeId),
    [to]: [...target.slice(0, at), activeId, ...target.slice(at)],
  };
}

/**
 * Where a drop lands: the section the dragged id ended in, and its index there counted
 * without itself (as `placeTodo` expects), after reordering onto the row it was dropped on.
 * `crossedAt` is the row it entered another section at: it already sits just before that row,
 * so dropping there keeps it in place.
 */
export function dropTarget(
  page: Page,
  lists: DragLists,
  activeId: string,
  overId: string,
  crossedAt: string | null = null,
): { section: Section; index: number } | null {
  const section = containerOf(lists, activeId);
  if (!section) return null;
  const list = [...lists[section]];
  // Dropped on another row of the same section: take its place.
  const reorder = overId !== activeId && overId !== crossedAt && !overId.startsWith("section:");
  if (reorder && list.includes(overId)) {
    const from = list.indexOf(activeId);
    list.splice(from, 1);
    list.splice(list.indexOf(overId) + (from <= list.indexOf(overId) ? 1 : 0), 0, activeId);
  }
  const i = list.indexOf(activeId);
  // Map back onto the full section (moved to-dos included), using the new neighbours.
  const full = page[section].filter((t) => t.id !== activeId).map((t) => t.id);
  const prev = list[i - 1];
  const next = list[i + 1];
  const index = prev ? full.indexOf(prev) + 1 : next ? full.indexOf(next) : full.length;
  return { section, index };
}
