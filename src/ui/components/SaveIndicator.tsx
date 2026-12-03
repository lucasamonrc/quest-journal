import type { SaveState } from "../logic/todos";

const time = (d: Date) =>
  d.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit", hour12: false });

const link = "cursor-pointer underline underline-offset-2 hover:text-ink";

/** The mono save state in a section header: Saving…, Saved · 11:42, Not saved, or a conflict. */
export function SaveIndicator({ state }: { state: SaveState }) {
  if (state.kind === "idle") return null;
  return (
    <span
      aria-live="polite"
      className={state.kind === "error" || state.kind === "conflict" ? "text-fail" : ""}
    >
      {state.kind === "saving" && "Saving…"}
      {state.kind === "saved" && `Saved · ${time(state.at)}`}
      {state.kind === "error" && (
        <>
          <span title={state.error.detail ?? state.error.title}>Not saved</span>{" "}
          <button type="button" onClick={state.retry} className={link}>
            Retry
          </button>
        </>
      )}
      {state.kind === "conflict" && (
        <>
          Changed elsewhere —{" "}
          <button type="button" onClick={state.reload} className={link}>
            Reload
          </button>{" "}
          /{" "}
          <button type="button" onClick={state.keepMine} className={link}>
            Keep mine
          </button>
        </>
      )}
    </span>
  );
}
