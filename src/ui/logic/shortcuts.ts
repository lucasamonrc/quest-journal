// Keyboard shortcuts (docs/DESIGN.md §6).
import { useEffect, useRef } from "react";

export type Shortcut =
  | "older"
  | "newer"
  | "current"
  | "help"
  | "new"
  | "next"
  | "prev"
  | "toggle"
  | "edit";

const KEYS: Record<string, Shortcut> = {
  "[": "older",
  "]": "newer",
  t: "current",
  "?": "help",
  n: "new",
  j: "next",
  k: "prev",
  x: "toggle",
  Enter: "edit",
};

/** The shortcut a key means, if any. Pure, for testing. */
export const shortcutFor = (key: string): Shortcut | null => KEYS[key] ?? null;

function isTyping(target: EventTarget | null) {
  if (!(target instanceof HTMLElement)) return false;
  return (
    target.isContentEditable ||
    target.closest("input, textarea, select, [contenteditable], dialog[open]") !== null
  );
}

/** Calls `onShortcut` for shortcuts typed outside inputs, editors, and dialogs. */
export function useShortcuts(onShortcut: (s: Shortcut) => void) {
  const handler = useRef(onShortcut);
  useEffect(() => {
    handler.current = onShortcut;
  });
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || isTyping(e.target)) return;
      // Enter on a link or button already does the right thing.
      if (e.key === "Enter" && (e.target as HTMLElement).closest?.("a, button")) return;
      const s = shortcutFor(e.key);
      if (s) {
        e.preventDefault();
        handler.current(s);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
}

/** The keyboard help, by where the keys work. Shown by `?`. */
export const SHORTCUTS: { title: string; keys: [string[], string][] }[] = [
  {
    title: "Pages",
    keys: [
      [["["], "Previous week"],
      [["]"], "Next week"],
      [["t"], "This week"],
      [["?"], "Show this help"],
    ],
  },
  {
    title: "To-dos",
    keys: [
      [["n"], "New to-do"],
      [["j"], "Next to-do"],
      [["k"], "Previous to-do"],
      [["x"], "Check or uncheck"],
      [["enter"], "Edit the selected to-do"],
    ],
  },
  {
    title: "While editing a to-do",
    keys: [
      [["enter"], "New to-do below"],
      [["⌘", "enter"], "Check or uncheck"],
      [["⌫"], "Delete an empty to-do"],
      [["↑↓"], "Go to the next to-do, at the edges"],
      [["alt", "↑↓"], "Move the to-do"],
      [["esc"], "Stop editing"],
    ],
  },
  {
    title: "Formatting",
    keys: [
      [["⌘", "b"], "Bold"],
      [["⌘", "i"], "Italic"],
      [["⌘", "e"], "Code"],
      [["##", "space"], "Heading (notes)"],
      [["-", "space"], "List (notes)"],
      [["1.", "space"], "Numbered list (notes)"],
      [[">", "space"], "Quote (notes)"],
      [["tab"], "Indent a list item (notes)"],
    ],
  },
];
