import { Markdown } from "@tiptap/markdown";
import { type Editor, EditorContent, useEditor, useEditorState } from "@tiptap/react";
import { BubbleMenu } from "@tiptap/react/menus";
import { StarterKit } from "@tiptap/starter-kit";
import { SafeParagraph } from "./editorExtensions";
import { Placeholder } from "@tiptap/extensions";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { useAutosave } from "../logic/autosave";
import { useNotesSaver } from "../logic/notes";
import type { Page } from "../logic/types";

/**
 * The page's notes: paragraphs, nested lists, H2–H3, quotes, code blocks, dividers, and the
 * inline marks. Markdown shortcuts as you type; a bubble menu on selection. Autosaves with
 * `If-Match`, so an edit made elsewhere shows up as a conflict instead of being overwritten.
 */
export function NotesEditor({ page }: { page: Page }) {
  const editorRef = useRef<Editor | null>(null);
  const saverRef = useRef<ReturnType<typeof useNotesSaver> | null>(null);
  const autosave = useAutosave(page.notes, (md) => saverRef.current?.save(md));

  const replace = (md: string) => {
    autosave.reset(md);
    editorRef.current?.commands.setContent(md, { contentType: "markdown", emitUpdate: false });
  };
  const saver = useNotesSaver(page, { current: autosave.latest, replace });
  useEffect(() => {
    saverRef.current = saver;
  }, [saver]);

  const editor = useEditor({
    immediatelyRender: false,
    extensions: [
      SafeParagraph,
      StarterKit.configure({
        heading: { levels: [2, 3] },
        paragraph: false,
        underline: false,
        // A click on a link opens it in a new tab; edit its text with the keyboard.
        link: { openOnClick: true, autolink: true, linkOnPaste: true, defaultProtocol: "https" },
      }),
      Markdown,
      Placeholder.configure({ placeholder: "Notes for the week…" }),
    ],
    content: page.notes,
    contentType: "markdown",
    editorProps: { attributes: { "aria-label": "Notes", class: "notes outline-none" } },
    // Trailing empty paragraphs (where the caret sits) are not content.
    onUpdate: ({ editor: e }) => autosave.schedule(e.getMarkdown().trimEnd()),
    onBlur: () => autosave.flush(),
  });
  useEffect(() => {
    editorRef.current = editor;
  }, [editor]);

  // Newer notes from elsewhere (a refetch): show them if nothing local is waiting and you're
  // not typing. Otherwise the next save conflicts and asks what to keep.
  useEffect(() => {
    if (!editor || page.rev === saver.rev || saver.busy || autosave.isPending()) return;
    if (editor.isFocused) return;
    saver.resume(page.rev);
    replace(page.notes);
    // oxlint-disable-next-line react-hooks/exhaustive-deps -- runs on new server revisions only
  }, [editor, page.rev, page.notes]);

  if (!editor) {
    return <div className="notes min-h-[3lh] whitespace-pre-wrap text-ink-muted">{page.notes}</div>;
  }
  return (
    <>
      <BubbleMenu editor={editor}>
        <MarksMenu editor={editor} />
      </BubbleMenu>
      <EditorContent editor={editor} className="py-2" />
    </>
  );
}

/** Bold, italic, strike, code, and link for the selection. */
function MarksMenu({ editor }: { editor: Editor }) {
  const [linking, setLinking] = useState<string | null>(null);
  const active = useEditorState({
    editor,
    selector: ({ editor: e }) => ({
      bold: e.isActive("bold"),
      italic: e.isActive("italic"),
      strike: e.isActive("strike"),
      code: e.isActive("code"),
      link: e.isActive("link"),
    }),
  });
  const chain = () => editor.chain().focus();

  if (linking !== null) {
    return (
      <form
        className="flex border border-rule-strong bg-paper shadow-[0_2px_0_var(--color-rule)]"
        onSubmit={(e) => {
          e.preventDefault();
          const href = linking.trim();
          if (href) chain().extendMarkRange("link").setLink({ href }).run();
          else chain().extendMarkRange("link").unsetLink().run();
          setLinking(null);
        }}
      >
        <input
          // oxlint-disable-next-line jsx-a11y/no-autofocus -- opened on purpose from the menu
          autoFocus
          value={linking}
          onChange={(e) => setLinking(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Escape") {
              setLinking(null);
              editor.commands.focus();
            }
          }}
          placeholder="https://"
          aria-label="Link address"
          className="w-56 bg-transparent px-2 py-1 font-mono text-[12.5px] outline-none"
        />
      </form>
    );
  }

  return (
    <div
      role="toolbar"
      aria-label="Format"
      className="flex border border-rule-strong bg-paper shadow-[0_2px_0_var(--color-rule)]"
    >
      <MarkButton label="Bold" on={active.bold} run={() => chain().toggleBold().run()}>
        <b>B</b>
      </MarkButton>
      <MarkButton label="Italic" on={active.italic} run={() => chain().toggleItalic().run()}>
        <i>I</i>
      </MarkButton>
      <MarkButton label="Strikethrough" on={active.strike} run={() => chain().toggleStrike().run()}>
        <s>S</s>
      </MarkButton>
      <MarkButton label="Code" on={active.code} run={() => chain().toggleCode().run()}>
        <span className="font-mono text-[12px]">{"<>"}</span>
      </MarkButton>
      <MarkButton
        label="Link"
        on={active.link}
        run={() => setLinking((editor.getAttributes("link").href as string | undefined) ?? "")}
      >
        <span className="underline underline-offset-2">link</span>
      </MarkButton>
    </div>
  );
}

function MarkButton({
  label,
  on,
  run,
  children,
}: {
  label: string;
  on: boolean;
  run: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      aria-pressed={on}
      onClick={run}
      className={`min-w-8 cursor-pointer px-2 py-1 text-sm hover:bg-rule ${on ? "text-accent" : ""}`}
    >
      {children}
    </button>
  );
}
