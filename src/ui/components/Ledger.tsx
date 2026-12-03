import { Link } from "@tanstack/react-router";
import { parseInline, safeHref, shortDay } from "../logic/format";
import type { Todo } from "../logic/types";

/** A to-do's inline Markdown, read-only. */
export function InlineText({ md }: { md: string }) {
  return (
    <>
      {parseInline(md).map((t, i) => {
        // oxlint-disable-next-line no-array-index-key -- tokens of one immutable string
        const key = i;
        switch (t.kind) {
          case "strong":
            return (
              <strong key={key} className="font-semibold">
                {t.text}
              </strong>
            );
          case "em":
            return <em key={key}>{t.text}</em>;
          case "strike":
            return <s key={key}>{t.text}</s>;
          case "code":
            return (
              <code key={key} className="rounded-sm bg-rule px-1 font-mono text-[0.86em]">
                {t.text}
              </code>
            );
          case "link": {
            const href = safeHref(t.href);
            return href ? (
              <a
                key={key}
                href={href}
                target="_blank"
                rel="noreferrer"
                className="text-accent underline decoration-1 underline-offset-2"
              >
                {t.text}
              </a>
            ) : (
              <span key={key}>{t.text}</span>
            );
          }
          default:
            return <span key={key}>{t.text}</span>;
        }
      })}
    </>
  );
}

/** The check box, drawn: open, done, or moved (→). Read-only until milestone 4. */
function Box({ status }: { status: Todo["status"] }) {
  return (
    <span
      aria-hidden="true"
      className={`mt-[5px] grid size-[15px] flex-none place-items-center rounded-sm border font-mono text-[11px] leading-none ${
        status === "done"
          ? "border-ink bg-ink text-paper"
          : status === "moved"
            ? "border-rule-strong text-ink-muted"
            : "border-rule-strong"
      }`}
    >
      {status === "done" ? "✓" : status === "moved" ? "→" : ""}
    </span>
  );
}

/**
 * One line of the ledger. Carried to-dos show `↻ n`; moved originals are struck through
 * with `→ date`, linking to where the task went.
 */
export function TodoLine({ todo }: { todo: Todo }) {
  const word = todo.status === "open" ? "open" : todo.status === "done" ? "done" : "moved";
  return (
    <li className="flex gap-3 py-2">
      <Box status={todo.status} />
      <span className="sr-only">{word}: </span>
      <span
        className={`min-w-0 flex-1 break-words ${
          todo.status === "done"
            ? "text-ink-muted line-through decoration-1"
            : todo.status === "moved"
              ? "text-ink-muted line-through decoration-1"
              : ""
        }`}
      >
        {todo.text ? <InlineText md={todo.text} /> : <span className="italic">(empty)</span>}
      </span>
      {todo.carryCount > 0 && todo.status !== "moved" && (
        <span
          className="flex-none pt-px font-mono text-[12.5px] text-ink-muted"
          title={`Carried over ${todo.carryCount} time${todo.carryCount === 1 ? "" : "s"}`}
        >
          ↻ {todo.carryCount}
        </span>
      )}
      {todo.status === "moved" && todo.movedTo && (
        <Link
          to="/week/$date"
          params={{ date: todo.movedTo }}
          className="flex-none pt-px font-mono text-[12.5px] text-ink-muted hover:text-accent"
          title="Moved to that week's page"
        >
          → {shortDay(todo.movedTo)}
        </Link>
      )}
    </li>
  );
}
