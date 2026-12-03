import { type ReactNode, useEffect, useId, useRef } from "react";

/** A native modal <dialog>: focus trap, Esc to close, and a backdrop for free. */
export function Dialog({
  open,
  onClose,
  title,
  children,
  footer,
  wide,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  footer: ReactNode;
  /** Room for two columns. */
  wide?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onClose={onClose}
      className={`m-auto ${wide ? "w-[min(720px,calc(100vw-32px))]" : "w-[min(520px,calc(100vw-32px))]"} max-h-[calc(100dvh-32px)] rounded-sm border border-rule-strong bg-paper p-0 text-ink backdrop:bg-black/35`}
    >
      {open && (
        <>
          <div className="px-[22px] pt-5 pb-2">
            <h3 id={titleId} className="mb-3 text-[17px] font-medium">
              {title}
            </h3>
            {children}
          </div>
          <div className="flex justify-end gap-2 px-[22px] pt-3 pb-[18px]">{footer}</div>
        </>
      )}
    </dialog>
  );
}

/** Numbered steps, ruled between: "what will happen". */
export function Steps({ children }: { children: ReactNode[] }) {
  return (
    <ol className="mb-4 list-none p-0">
      {children.map((c, i) => (
        // oxlint-disable-next-line no-array-index-key -- static, ordered content
        <li key={i} className="relative border-t border-rule py-1.5 pl-[30px] text-sm">
          <span className="absolute top-2 left-0 font-mono text-xs text-ink-muted">{i + 1}</span>
          {c}
        </li>
      ))}
    </ol>
  );
}
