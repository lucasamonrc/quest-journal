import { Extension } from "@tiptap/core";
import { Document } from "@tiptap/extension-document";
import { Markdown } from "@tiptap/markdown";
import { type Editor, EditorContent, useEditor } from "@tiptap/react";
import { StarterKit } from "@tiptap/starter-kit";
import { SafeParagraph } from "./editorExtensions";
import { forwardRef, useEffect, useImperativeHandle, useRef } from "react";

const editorClass = (done?: boolean) =>
  `min-w-0 break-words outline-none ${done ? "text-ink-muted line-through decoration-1" : ""} [&_a]:cursor-pointer [&_a]:text-accent [&_a]:underline [&_a]:underline-offset-2 [&_code]:rounded-sm [&_code]:bg-rule [&_code]:px-1 [&_code]:font-mono [&_code]:text-[0.86em]`;

/** Puts the caret at the start or end and focuses the editor right away. */
function focusNow(editor: Editor, at: "start" | "end") {
  const end = editor.state.doc.content.size - 1;
  editor.commands.setTextSelection(at === "end" ? Math.max(1, end) : 1);
  editor.view.focus();
}

/** A to-do is one line: a document holding exactly one paragraph. */
const OneLine = Document.extend({ content: "paragraph" });

export type EditorKeys = {
  /** Enter: save and start a new to-do below. */
  onEnter: () => void;
  /** Backspace in an empty to-do: delete it. */
  onDeleteEmpty: () => void;
  /** Escape: leave the editor (the row keeps focus for j/k/x). */
  onEscape: () => void;
  /** ↑ / ↓ at the first / last position: go to the previous / next to-do. */
  onArrowOut: (direction: -1 | 1) => void;
  /** Alt+↑ / Alt+↓: move the to-do up or down. */
  onMove: (direction: -1 | 1) => void;
  /** Mod+Enter: check or uncheck. */
  onToggle: () => void;
};

export type TodoEditorHandle = { focus: (at?: "start" | "end") => void };

/**
 * Inline rich text for one to-do: bold, italic, strikethrough, code, links (pasted URLs
 * become links). Markdown in and out, so the API never sees editor JSON.
 */
export const TodoEditor = forwardRef<
  TodoEditorHandle,
  {
    markdown: string;
    label: string;
    done?: boolean;
    onChange: (markdown: string) => void;
    onBlur: () => void;
    onFocus?: () => void;
    /** Focus as soon as the editor exists (new rows, arrow navigation, moves). */
    focusAt?: "start" | "end" | null;
    onAutoFocused?: () => void;
  } & EditorKeys
>(function TodoEditor(
  { markdown, label, done, onChange, onBlur, onFocus, focusAt, onAutoFocused, ...keys },
  ref,
) {
  // Keyboard handlers live in a ref so the editor is created once.
  const latest = useRef({ keys, onChange, onBlur, onFocus, onAutoFocused });
  useEffect(() => {
    latest.current = { keys, onChange, onBlur, onFocus, onAutoFocused };
  });

  const editor = useEditor({
    immediatelyRender: false,
    extensions: [
      OneLine,
      SafeParagraph,
      StarterKit.configure({
        document: false,
        paragraph: false,
        blockquote: false,
        bulletList: false,
        orderedList: false,
        listItem: false,
        listKeymap: false,
        codeBlock: false,
        heading: false,
        horizontalRule: false,
        hardBreak: false,
        dropcursor: false,
        gapcursor: false,
        trailingNode: false,
        underline: false,
        // A click on a link opens it in a new tab; edit its text with the keyboard.
        link: { openOnClick: true, autolink: true, linkOnPaste: true, defaultProtocol: "https" },
      }),
      Markdown,
      Extension.create({
        name: "todoKeys",
        priority: 1000,
        addKeyboardShortcuts() {
          return {
            Enter: () => (latest.current.keys.onEnter(), true),
            "Mod-Enter": () => (latest.current.keys.onToggle(), true),
            Escape: () => (latest.current.keys.onEscape(), true),
            Backspace: ({ editor: e }) => {
              if (!e.isEmpty) return false;
              latest.current.keys.onDeleteEmpty();
              return true;
            },
            ArrowUp: ({ editor: e }) => {
              if (e.state.selection.from > 1) return false;
              latest.current.keys.onArrowOut(-1);
              return true;
            },
            ArrowDown: ({ editor: e }) => {
              if (e.state.selection.to < e.state.doc.content.size - 1) return false;
              latest.current.keys.onArrowOut(1);
              return true;
            },
            "Alt-ArrowUp": () => (latest.current.keys.onMove(-1), true),
            "Alt-ArrowDown": () => (latest.current.keys.onMove(1), true),
          };
        },
      }),
    ],
    content: markdown,
    contentType: "markdown",
    editorProps: {
      attributes: {
        "aria-label": label,
        class: editorClass(done),
      },
    },
    onUpdate: ({ editor: e }) => latest.current.onChange(e.getMarkdown()),
    onBlur: () => latest.current.onBlur(),
    onFocus: () => latest.current.onFocus?.(),
  });

  // Strike-through follows the done state without recreating the editor.
  useEffect(() => {
    editor?.setOptions({
      editorProps: {
        attributes: {
          "aria-label": label,
          class: editorClass(done),
        },
      },
    });
  }, [editor, done, label]);

  useEffect(() => {
    if (!editor || !focusAt) return;
    // EditorContent attaches the view in its own effect, and dev mode may build the editor
    // twice; retry shortly until a live, attached editor really has focus.
    let timer: ReturnType<typeof setTimeout> | undefined;
    let tries = 0;
    const attempt = () => {
      if (!editor.isDestroyed && editor.view.dom.isConnected) {
        // Not commands.focus(): it waits for an animation frame, which background tabs delay.
        focusNow(editor, focusAt);
        if (editor.view.hasFocus()) {
          latest.current.onAutoFocused?.();
          return;
        }
      }
      if (++tries < 30) timer = setTimeout(attempt, 16);
    };
    // setTimeout, not requestAnimationFrame: rAF pauses in background tabs.
    timer = setTimeout(attempt, 0);
    return () => clearTimeout(timer);
  }, [editor, focusAt]);

  useImperativeHandle(ref, () => ({ focus: (at = "end") => editor && focusNow(editor, at) }), [
    editor,
  ]);

  if (!editor) {
    // Before the editor mounts (one frame), keep the row's height and text.
    return <div className="min-h-[1lh] text-ink-muted">{markdown}</div>;
  }
  return <EditorContent editor={editor} className="min-w-0 flex-1" />;
});
