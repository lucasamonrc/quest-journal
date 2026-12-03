import type { ReactNode } from "react";

/** A numbered section: hairline above, sentence-case header at text size. */
export function Section({
  n,
  title,
  meta,
  children,
}: {
  n: number;
  title: string;
  meta?: ReactNode;
  children: ReactNode;
}) {
  const id = `section-${n}`;
  return (
    <section aria-labelledby={id} className="mt-6 border-t border-rule pt-4">
      <h2 className="flex items-baseline gap-3 font-medium">
        <span className="font-mono text-[12.5px] font-normal text-ink-muted">{n}</span>
        <span id={id}>{title}</span>
        {meta && (
          <span className="ml-auto flex items-baseline gap-2 font-mono text-[12.5px] font-normal text-ink-muted">
            {meta}
          </span>
        )}
      </h2>
      <div className="mt-1">{children}</div>
    </section>
  );
}
