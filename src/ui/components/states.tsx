import type { ApiError } from "../logic/types";

/** Placeholder rows at the real to-do row height, so nothing jumps when data lands. */
export function SkeletonRows({ rows = 3 }: { rows?: number }) {
  return (
    <ul aria-hidden="true">
      {Array.from({ length: rows }, (_row, i) => (
        <li key={i} className="flex h-10 items-center gap-3">
          <span className="size-[15px] rounded-sm border border-rule-strong" />
          <span
            className="h-3 rounded-sm bg-rule motion-safe:animate-pulse"
            style={{ width: `${[62, 44, 70][i % 3]}%` }}
          />
        </li>
      ))}
    </ul>
  );
}

/** An API error, inline, with the server's words verbatim and a Retry. */
export function ApiErrorNotice({
  error,
  onRetry,
  what = "load this",
}: {
  error: ApiError;
  onRetry?: () => void;
  what?: string;
}) {
  return (
    <div role="alert" className="my-4 border-l-2 border-fail bg-hl px-4 py-3">
      <p className="text-sm font-medium text-fail">
        Couldn't {what}
        {error.status ? <span className="font-mono font-normal"> · {error.status}</span> : null}
        {error.title ? ` · ${error.title}` : null}
      </p>
      {error.detail && (
        <pre className="mt-1.5 font-mono text-[13px] whitespace-pre-wrap">{error.detail}</pre>
      )}
      {onRetry && (
        <button type="button" className="btn mt-2" onClick={onRetry}>
          Retry
        </button>
      )}
    </div>
  );
}
