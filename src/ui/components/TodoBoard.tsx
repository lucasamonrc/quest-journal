import {
  type CollisionDetection,
  DndContext,
  type DragEndEvent,
  type DragOverEvent,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  pointerWithin,
  useDroppable,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import {
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { type ReactNode, useCallback, useEffect, useRef, useState } from "react";
import { useAutosave } from "../logic/autosave";
import {
  type DragLists,
  SECTIONS,
  type Section as SectionName,
  allTodos,
  dragLists,
  dragOver,
  dropTarget,
  findTodo,
  stepTarget,
} from "../logic/ledger";
import { useShortcuts } from "../logic/shortcuts";
import { useSaveState, useTodoActions } from "../logic/todos";
import type { Page, Todo } from "../logic/types";
import { TodoLine } from "./Ledger";
import { SaveIndicator } from "./SaveIndicator";
import { Section } from "./Section";
import { TodoEditor } from "./TodoEditor";

type Focus = { id: string; at: "start" | "end" } | null;

const focusRow = (id: string | undefined) =>
  id && document.querySelector<HTMLElement>(`[data-todo="${id}"]`)?.focus();
type Actions = ReturnType<typeof useTodoActions>;

/**
 * The row under the pointer wins over the section around it; a section (an empty one, or its
 * gaps) catches the rest. Off both lists, the nearest row.
 */
const collision: CollisionDetection = (args) => {
  const hits = pointerWithin(args);
  const rows = hits.filter((h) => !String(h.id).startsWith("section:"));
  if (rows.length) return rows;
  if (hits.length) return hits;
  return closestCenter(args);
};

const TITLES: Record<SectionName, string> = { priority: "Priority", general: "General" };
const EMPTY: Record<SectionName, string> = {
  priority: "No priorities yet.",
  general: "No general to-dos yet.",
};

/**
 * Priority and General, editable. One drag context spans both so a to-do can move between
 * them. Keyboard: n new, j/k select, x check, enter edit, esc stop, alt+↑↓ move.
 */
export function TodoBoard({ page }: { page: Page }) {
  const date = page.date;
  const actions = useTodoActions(date);
  const [focus, setFocus] = useState<Focus>(null);
  // Rows made in this session: an empty one is dropped when you leave it.
  const fresh = useRef(new Set<string>());
  const gone = useRef(new Set<string>());

  const editable = allTodos(page).filter((t) => t.status !== "moved");

  const create = useCallback(
    async (section: SectionName, after?: string) => {
      const todo = await actions.create(section, after);
      if (todo) {
        fresh.current.add(todo.id);
        setFocus({ id: todo.id, at: "start" });
      }
    },
    [actions],
  );

  const remove = (todo: Todo, focusPrevious: boolean) => {
    if (gone.current.has(todo.id)) return;
    gone.current.add(todo.id);
    if (focusPrevious) {
      const i = editable.findIndex((t) => t.id === todo.id);
      const prev = editable[i - 1] ?? editable[i + 1];
      if (prev) setFocus({ id: prev.id, at: "end" });
    }
    actions.remove(todo);
  };

  const step = (todo: Todo, direction: -1 | 1) => {
    const target = stepTarget(page, todo.id, direction);
    if (!target) return;
    actions.move(todo.id, target.section, target.index);
    setFocus({ id: todo.id, at: "end" });
  };

  useShortcuts((s) => {
    const list = editable;
    // j/k/x act on the focused row (they never fire while an editor has focus).
    const focused = document.activeElement?.closest<HTMLElement>("[data-todo]")?.dataset.todo;
    const i = list.findIndex((t) => t.id === focused);
    const todo = list[i];
    if (s === "next") focusRow(list[Math.min(list.length - 1, i + 1)]?.id);
    if (s === "prev") focusRow(list[Math.max(0, i - 1)]?.id);
    if (s === "toggle" && todo) actions.toggle(todo);
    if (s === "edit" && todo) setFocus({ id: todo.id, at: "end" });
    if (s === "new") void create(todo?.section ?? "general", todo?.id ?? page.general.at(-1)?.id);
  });

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  // While dragging: the sortable ids per section, so the other section makes room.
  const [drag, setDrag] = useState<DragLists | null>(null);
  const crossedAt = useRef<string | null>(null);

  const onDragOver = ({ active, over }: DragOverEvent) => {
    if (!over) return;
    setDrag((lists) => {
      const current = lists ?? dragLists(page);
      const next = dragOver(current, String(active.id), String(over.id));
      if (next !== current) crossedAt.current = String(over.id);
      return next;
    });
  };

  const onDragEnd = ({ active, over }: DragEndEvent) => {
    const lists = drag ?? dragLists(page);
    setDrag(null);
    const at = crossedAt.current;
    crossedAt.current = null;
    if (!over) return;
    const id = String(active.id);
    const target = dropTarget(page, lists, id, String(over.id), at);
    const from = findTodo(page, id);
    if (!target || !from) return;
    // Back where it started: nothing to save.
    const unchanged =
      target.section === from.section &&
      target.index === page[from.section].findIndex((t) => t.id === id);
    if (unchanged) return;
    actions.move(id, target.section, target.index);
  };

  const onDragCancel = () => {
    setDrag(null);
    crossedAt.current = null;
  };

  /** A section's rows, in drag order while dragging. */
  const rowsOf = (section: SectionName): Todo[] => {
    if (!drag) return page[section];
    const moved = page[section].filter((t) => t.status === "moved");
    const live = drag[section].map((id) => findTodo(page, id)).filter((t): t is Todo => Boolean(t));
    return [...live, ...moved];
  };

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={collision}
      onDragOver={onDragOver}
      onDragEnd={onDragEnd}
      onDragCancel={onDragCancel}
    >
      {SECTIONS.map((section, si) => (
        <Section
          key={section}
          n={si + 1}
          title={TITLES[section]}
          meta={<SectionMeta date={date} section={section} todos={page[section]} />}
        >
          <SectionList section={section} todos={rowsOf(section)}>
            {rowsOf(section).length === 0 && (
              <li className="py-2 text-sm text-ink-muted">{EMPTY[section]}</li>
            )}
            {rowsOf(section).map((todo, i) =>
              todo.status === "moved" ? (
                <TodoLine key={todo.id} todo={todo} />
              ) : (
                <TodoItem
                  key={todo.id}
                  todo={todo}
                  label={`${TITLES[section]} to-do ${i + 1}`}
                  actions={actions}
                  focusAt={focus?.id === todo.id ? focus.at : null}
                  onAutoFocused={() => setFocus(null)}
                  onEnter={(empty) => !empty && void create(section, todo.id)}
                  onDeleteEmpty={() => remove(todo, true)}
                  onLeaveEmpty={() => fresh.current.has(todo.id) && remove(todo, false)}
                  onEscape={() => focusRow(todo.id)}
                  onArrowOut={(d) => {
                    const j = editable.findIndex((t) => t.id === todo.id) + d;
                    const next = editable[j];
                    if (next) setFocus({ id: next.id, at: d === -1 ? "end" : "start" });
                  }}
                  onMove={(d) => step(todo, d)}
                  onDelete={() => remove(todo, false)}
                />
              ),
            )}
          </SectionList>
          <button
            type="button"
            onClick={() => void create(section, page[section].at(-1)?.id)}
            className="mt-1 flex w-full cursor-pointer items-center gap-3 py-2 text-left text-sm text-ink-muted hover:text-ink"
          >
            <span aria-hidden="true" className="grid size-[15px] place-items-center font-mono">
              +
            </span>
            Add a to-do
          </button>
        </Section>
      ))}
    </DndContext>
  );
}

function SectionList({
  section,
  todos,
  children,
}: {
  section: SectionName;
  todos: Todo[];
  children: ReactNode;
}) {
  const { setNodeRef, isOver } = useDroppable({ id: `section:${section}` });
  const ids = todos.filter((t) => t.status !== "moved").map((t) => t.id);
  return (
    <SortableContext id={section} items={ids} strategy={verticalListSortingStrategy}>
      <ul ref={setNodeRef} className={`min-h-2 ${isOver ? "bg-rule/40" : ""}`}>
        {children}
      </ul>
    </SortableContext>
  );
}

function TodoItem({
  todo,
  label,
  actions,
  focusAt,
  onAutoFocused,
  onEnter,
  onDeleteEmpty,
  onLeaveEmpty,
  onEscape,
  onArrowOut,
  onMove,
  onDelete,
}: {
  todo: Todo;
  label: string;
  actions: Actions;
  focusAt: "start" | "end" | null;
  onAutoFocused: () => void;
  onEnter: (empty: boolean) => void;
  onDeleteEmpty: () => void;
  onLeaveEmpty: () => void;
  onEscape: () => void;
  onArrowOut: (d: -1 | 1) => void;
  onMove: (d: -1 | 1) => void;
  onDelete: () => void;
}) {
  const { setNodeRef, transform, transition, isDragging, attributes, listeners } = useSortable({
    id: todo.id,
  });
  const autosave = useAutosave(todo.text, (text) => void actions.saveText(todo, text));
  const done = todo.status === "done";

  // Focus left the row (not just moved to its checkbox or buttons): save, and drop a fresh
  // row that was never filled in. A native listener: list items take no React handlers.
  const row = useRef<HTMLLIElement | null>(null);
  const leave = useRef(() => {});
  useEffect(() => {
    leave.current = () => {
      autosave.flush();
      if (!autosave.latest().trim()) onLeaveEmpty();
    };
  });
  useEffect(() => {
    const node = row.current;
    if (!node) return;
    const onFocusOut = (e: FocusEvent) => {
      if (!node.contains(e.relatedTarget as Node | null)) leave.current();
    };
    node.addEventListener("focusout", onFocusOut);
    return () => node.removeEventListener("focusout", onFocusOut);
  }, []);

  return (
    <li
      ref={(node) => {
        setNodeRef(node);
        row.current = node;
      }}
      style={{
        transform: CSS.Transform.toString(transform),
        transition,
      }}
      data-todo={todo.id}
      tabIndex={-1}
      className={`group relative flex items-start gap-3 bg-paper py-2 outline-none focus:bg-rule/50 focus:shadow-[inset_2px_0_0_var(--color-accent)] ${
        isDragging ? "z-10 shadow-[0_2px_0_var(--color-rule-strong)]" : ""
      }`}
    >
      <button
        type="button"
        {...attributes}
        {...listeners}
        aria-label={`Move “${todo.text || "empty to-do"}”`}
        className="order-last min-w-6 flex-none cursor-grab touch-none px-1 text-center font-mono text-[13px] leading-6 text-ink-muted active:cursor-grabbing sm:absolute sm:top-2 sm:-left-6 sm:opacity-0 sm:group-hover:opacity-100 sm:focus-visible:opacity-100"
      >
        ⋮⋮
      </button>
      <label className="mt-[5px] grid size-[15px] flex-none cursor-pointer place-items-center">
        <input
          type="checkbox"
          checked={done}
          onChange={() => actions.toggle(todo)}
          aria-label={done ? "Mark as open" : "Mark as done"}
          className="peer sr-only"
        />
        <span
          aria-hidden="true"
          className={`grid size-[15px] place-items-center rounded-sm border font-mono text-[11px] leading-none peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-accent ${
            done ? "border-ink bg-ink text-paper" : "border-rule-strong hover:border-ink"
          }`}
        >
          {done ? "✓" : ""}
        </span>
      </label>
      <TodoEditor
        markdown={todo.text}
        label={label}
        done={done}
        focusAt={focusAt}
        onAutoFocused={onAutoFocused}
        onChange={autosave.schedule}
        onBlur={autosave.flush}
        onEnter={() => {
          autosave.flush();
          onEnter(!autosave.latest().trim());
        }}
        onDeleteEmpty={onDeleteEmpty}
        onEscape={() => {
          autosave.flush();
          onEscape();
        }}
        onArrowOut={(d) => {
          autosave.flush();
          onArrowOut(d);
        }}
        onMove={(d) => {
          autosave.flush();
          onMove(d);
        }}
        onToggle={() => actions.toggle(todo)}
      />
      {todo.carryCount > 0 && (
        <span
          className="flex-none pt-px font-mono text-[12.5px] text-ink-muted"
          title={`Carried over ${todo.carryCount} time${todo.carryCount === 1 ? "" : "s"}`}
        >
          ↻ {todo.carryCount}
        </span>
      )}
      <button
        type="button"
        onClick={onDelete}
        aria-label={`Delete “${todo.text || "empty to-do"}”`}
        className="min-w-6 flex-none cursor-pointer px-1 text-center font-mono text-[13px] leading-6 text-ink-muted opacity-0 group-focus-within:opacity-100 group-hover:opacity-100 hover:text-fail focus-visible:opacity-100 max-sm:opacity-100"
      >
        ×
      </button>
    </li>
  );
}

function SectionMeta({
  date,
  section,
  todos,
}: {
  date: string;
  section: SectionName;
  todos: Todo[];
}) {
  const state = useSaveState(date, section);
  const n = (s: Todo["status"]) => todos.filter((t) => t.status === s).length;
  const counts = [
    n("open") && `${n("open")} open`,
    n("done") && `${n("done")} done`,
    n("moved") && `${n("moved")} moved`,
  ]
    .filter(Boolean)
    .join(" · ");
  return (
    <>
      {counts && <span>{counts}</span>}
      {counts && state.kind !== "idle" && <span aria-hidden="true">|</span>}
      <SaveIndicator state={state} />
    </>
  );
}
