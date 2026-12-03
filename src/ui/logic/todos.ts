// To-do mutations with optimistic cache updates, and the per-section save state shown in
// each section header ("Saved · 11:42", "Saving…", "Not saved · Retry").
import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useMemo, useSyncExternalStore } from "react";
import { type ApiError, type Page, type Todo, api } from "../api/client";
import { findTodo, insertTodo, placeTodo, removeTodo, replaceTodo, type Section } from "./ledger";

export type SaveState =
  | { kind: "idle" }
  | { kind: "saving" }
  | { kind: "saved"; at: Date }
  | { kind: "error"; error: ApiError; retry: () => void }
  | { kind: "conflict"; reload: () => void; keepMine: () => void };

/** What a save state belongs to: a to-do section, or the page's notes. */
export type SaveKey = Section | "notes";

const IDLE: SaveState = { kind: "idle" };

/** A tiny external store: one save state per section (and the notes), shared by its rows. */
class SaveStates {
  private states = new Map<SaveKey, SaveState>();
  private pending = new Map<SaveKey, number>();
  private listeners = new Set<() => void>();

  subscribe = (fn: () => void) => {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  };

  get = (section: SaveKey): SaveState => this.states.get(section) ?? IDLE;

  set(section: SaveKey, state: SaveState) {
    this.states.set(section, state);
    for (const fn of this.listeners) fn();
  }

  /**
   * Runs one save and reflects it in the section's state. Resolves `undefined` on failure.
   * With `onConflict`, a 412 becomes a conflict state instead of a plain error.
   */
  async track<T>(
    section: SaveKey,
    run: () => Promise<T>,
    retry: () => void,
    onConflict?: () => Extract<SaveState, { kind: "conflict" }>,
  ): Promise<T | undefined> {
    this.pending.set(section, (this.pending.get(section) ?? 0) + 1);
    this.set(section, { kind: "saving" });
    try {
      const result = await run();
      const left = (this.pending.get(section) ?? 1) - 1;
      this.pending.set(section, left);
      // A later success clears an earlier error: failed toggles and moves were rolled back,
      // and a newer text save carries the latest text.
      if (left === 0) {
        this.set(section, { kind: "saved", at: new Date() });
      }
      return result;
    } catch (error) {
      this.pending.set(section, (this.pending.get(section) ?? 1) - 1);
      const conflict = onConflict && (error as ApiError).status === 412;
      this.set(
        section,
        conflict ? onConflict() : { kind: "error", error: error as ApiError, retry },
      );
      return undefined;
    }
  }
}

const stores = new Map<string, SaveStates>();
export const storeFor = (date: string) => {
  let s = stores.get(date);
  if (!s) stores.set(date, (s = new SaveStates()));
  return s;
};

export function useSaveState(date: string, section: SaveKey): SaveState {
  const store = storeFor(date);
  return useSyncExternalStore(
    store.subscribe,
    () => store.get(section),
    () => IDLE,
  );
}

/**
 * Every write to a page's to-dos. Toggles, moves, and deletes update the cache first and roll
 * back on failure; creates wait for the server so the new row has its real id.
 */
export function useTodoActions(date: string) {
  const qc = useQueryClient();
  const key = useMemo(() => ["page", date] as const, [date]);
  const store = storeFor(date);

  const read = useCallback(() => qc.getQueryData<Page>(key), [qc, key]);
  const write = useCallback(
    (fn: (p: Page) => Page) => qc.setQueryData<Page>(key, (p) => (p ? fn(p) : p)),
    [qc, key],
  );
  // The index shows open counts; refresh it after changes settle.
  const refreshIndex = useCallback(() => void qc.invalidateQueries({ queryKey: ["pages"] }), [qc]);

  return useMemo(() => {
    const toggle = (todo: Todo) => {
      if (todo.status === "moved") return;
      const completed = todo.status === "open";
      const before = read();
      write((p) => replaceTodo(p, { ...todo, status: completed ? "done" : "open" }));
      void store
        .track(
          todo.section,
          async () => {
            const saved = await api.updateTodo(todo.id, { completed });
            write((p) =>
              replaceTodo(p, { ...saved, text: findTodo(p, saved.id)?.text ?? saved.text }),
            );
            refreshIndex();
            return true;
          },
          () => toggle(todo),
        )
        .then((ok) => {
          if (ok === undefined && before) write(() => before);
        });
    };

    const saveText = (todo: Todo, text: string) =>
      store.track(
        todo.section,
        async () => {
          const saved = await api.updateTodo(todo.id, { text });
          write((p) => {
            const current = findTodo(p, saved.id);
            // Keep any newer local state (e.g. a toggle made while saving).
            return current
              ? replaceTodo(p, { ...current, text: saved.text, updatedAt: saved.updatedAt })
              : p;
          });
          return saved;
        },
        () => void saveText(todo, text),
      );

    const create = async (section: Section, after?: string) => {
      const created = await store.track(
        section,
        () => api.createTodo(date, { section, text: "", after }),
        () => void create(section, after),
      );
      if (created) {
        write((p) => insertTodo(p, created, after));
        refreshIndex();
      }
      return created;
    };

    const remove = (todo: Todo) => {
      const before = read();
      write((p) => removeTodo(p, todo.id));
      void store
        .track(
          todo.section,
          async () => {
            await api.deleteTodo(todo.id);
            refreshIndex();
            return true;
          },
          () => remove(todo),
        )
        .then((ok) => {
          if (ok === undefined && before) write(() => before);
        });
    };

    const move = (id: string, section: Section, index: number) => {
      const before = read();
      if (!before) return;
      const placed = placeTodo(before, id, section, index);
      write(() => placed.page);
      void store
        .track(
          section,
          async () => {
            const saved = await api.moveTodo(id, {
              section,
              after: placed.after,
              before: placed.before,
            });
            write((p) => {
              const current = findTodo(p, id);
              return current
                ? replaceTodo(p, { ...current, section: saved.section, position: saved.position })
                : p;
            });
            refreshIndex();
            return true;
          },
          () => move(id, section, index),
        )
        .then((ok) => {
          if (ok === undefined) write(() => before);
        });
    };

    return { toggle, saveText, create, remove, move };
  }, [date, read, write, refreshIndex, store]);
}
