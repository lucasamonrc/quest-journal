import { Link, useNavigate, useParams } from "@tanstack/react-router";
import { type ReactNode, useState } from "react";
import { openCount, shortDay, weekRange, yearOf } from "../logic/format";
import { neighbors, weekList } from "../logic/navigation";
import { useCurrentWeek, usePages } from "../logic/queries";
import { SHORTCUTS, useShortcuts } from "../logic/shortcuts";
import type { PageSummary } from "../logic/types";
import { Dialog } from "./Dialog";
import { Mark } from "./illustrations";

/** Source code, CI runs, and deploys. */
const REPO_URL = "https://github.com/lucasamonrc/quest-journal";

/**
 * Desktop: a narrow index of pages on the left and the page column centered.
 * Mobile: the index becomes a top switcher with previous/next.
 */
export function Shell({ children }: { children: ReactNode }) {
  const navigate = useNavigate();
  const params = useParams({ strict: false }) as { date?: string };
  const current = useCurrentWeek();
  const pages = usePages();
  const [help, setHelp] = useState(false);

  const weeks = weekList(pages.data?.map((p) => p.date) ?? [], current.data);
  const active = params.date ?? current.data;
  const { newer, older } = active ? neighbors(weeks, active) : { newer: null, older: null };
  const go = (date: string | null | undefined) =>
    date && void navigate({ to: "/week/$date", params: { date } });

  useShortcuts((s) => {
    if (s === "older") go(older);
    if (s === "newer") go(newer);
    if (s === "current") go(current.data);
    if (s === "help") setHelp(true);
  });

  return (
    <div className="mx-auto min-h-dvh max-w-[1100px] lg:grid lg:grid-cols-[208px_1fr] lg:gap-10 lg:px-6">
      <aside className="max-lg:hidden">
        <div className="sticky top-0 flex max-h-dvh flex-col py-8">
          <Brand />
          <Index
            pages={pages.data}
            loading={pages.isLoading}
            failed={Boolean(pages.error)}
            onRetry={() => void pages.refetch()}
            currentWeek={current.data}
            active={active}
          />
          <div className="mt-6 flex items-center gap-4 border-t border-rule pt-4 text-[13px] text-ink-muted">
            <button
              type="button"
              onClick={() => setHelp(true)}
              className="flex cursor-pointer items-center gap-1.5 hover:text-ink"
            >
              <span className="kbd">?</span> shortcuts
            </button>
            <a href="/api/docs" className="hover:text-ink">
              API
            </a>
            <a href={REPO_URL} className="hover:text-ink" title="Source, CI, and deploys">
              GitHub ↗
            </a>
          </div>
        </div>
      </aside>

      <div className="min-w-0">
        <MobileSwitcher
          weeks={weeks}
          active={active}
          newer={newer}
          older={older}
          currentWeek={current.data}
          onGo={go}
        />
        <main className="mx-auto max-w-[680px] px-4 pt-8 pb-24 sm:px-6 lg:px-0 lg:pt-12">
          {children}
        </main>
        {/* Phones have no sidebar: the same links, quietly, at the end of the page. */}
        <footer className="mx-auto flex max-w-[680px] gap-4 border-t border-rule px-4 py-5 text-[13px] text-ink-muted sm:px-6 lg:hidden">
          <a href="/api/docs" className="hover:text-ink">
            API
          </a>
          <a href={REPO_URL} className="hover:text-ink">
            GitHub ↗
          </a>
        </footer>
      </div>

      <Dialog
        open={help}
        onClose={() => setHelp(false)}
        title="Keyboard shortcuts"
        wide
        footer={
          <button type="button" className="btn" onClick={() => setHelp(false)}>
            Close
          </button>
        }
      >
        <div className="grid gap-5 sm:grid-cols-2 sm:gap-x-8">
          {SHORTCUTS.map((group) => (
            <section key={group.title} aria-labelledby={`keys-${group.title}`}>
              <h4
                id={`keys-${group.title}`}
                className="mb-2 font-mono text-[12px] tracking-wide text-ink-muted uppercase"
              >
                {group.title}
              </h4>
              <dl className="grid grid-cols-[96px_1fr] gap-x-3 gap-y-1.5 text-sm">
                {group.keys.map(([keys, label]) => (
                  <div key={label} className="contents">
                    <dt className="flex flex-wrap items-start gap-1">
                      {keys.map((k) => (
                        <kbd key={k} className="kbd">
                          {k}
                        </kbd>
                      ))}
                    </dt>
                    <dd>{label}</dd>
                  </div>
                ))}
              </dl>
            </section>
          ))}
        </div>
        <p className="mt-5 text-[13px] text-ink-muted">
          ⌘ is ctrl on Windows and Linux. Shortcuts pause while you type.
        </p>
      </Dialog>
    </div>
  );
}

/** The site's name. A heading: it titles the index of pages that follows it. */
function Brand() {
  return (
    <h2 className="font-medium whitespace-nowrap">
      <Link to="/" className="flex items-center gap-2">
        <Mark />
        Quest Journal
      </Link>
    </h2>
  );
}

function Index({
  pages,
  loading,
  failed,
  onRetry,
  currentWeek,
  active,
}: {
  pages: PageSummary[] | undefined;
  loading: boolean;
  failed: boolean;
  onRetry: () => void;
  currentWeek: string | undefined;
  active: string | undefined;
}) {
  const rows = [...(pages ?? [])];
  // The current week opens on first visit; list it before it exists.
  if (currentWeek && !rows.some((p) => p.date === currentWeek)) {
    rows.unshift({
      date: currentWeek,
      priority: { open: 0, done: 0, moved: 0 },
      general: { open: 0, done: 0, moved: 0 },
    });
  }
  const years = new Map<number, PageSummary[]>();
  for (const p of rows) years.set(yearOf(p.date), [...(years.get(yearOf(p.date)) ?? []), p]);

  return (
    <nav aria-label="Weeks" className="mt-6 min-h-0 flex-1 overflow-y-auto">
      {loading ? (
        <ul aria-hidden="true" className="space-y-3 pt-1">
          {[0, 1, 2, 3].map((i) => (
            <li key={i} className="h-3 w-4/5 rounded-sm bg-rule motion-safe:animate-pulse" />
          ))}
        </ul>
      ) : failed ? (
        <p className="text-sm text-fail">
          Couldn't load weeks.{" "}
          <button
            type="button"
            className="cursor-pointer text-accent hover:underline"
            onClick={onRetry}
          >
            Retry
          </button>
        </p>
      ) : (
        [...years].map(([year, list]) => (
          <div key={year} className="mb-4">
            <p className="mb-1 font-mono text-[11.5px] text-ink-muted">{year}</p>
            <ul>
              {list.map((p) => {
                const open = openCount(p);
                const isActive = p.date === active;
                return (
                  <li key={p.date}>
                    <Link
                      to="/week/$date"
                      params={{ date: p.date }}
                      aria-current={isActive ? "page" : undefined}
                      className={`-ml-3 flex items-baseline gap-2 border-l py-1 pl-3 font-mono text-[13px] hover:text-ink ${
                        isActive ? "border-ink text-ink" : "border-transparent text-ink-muted"
                      }`}
                    >
                      <span>{shortDay(p.date)}</span>
                      {p.date === currentWeek && (
                        <span className="text-accent" title="This week">
                          ●<span className="sr-only"> this week</span>
                        </span>
                      )}
                      <span className="ml-auto" title={`${open} open`}>
                        {open || "–"}
                        <span className="sr-only"> open</span>
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        ))
      )}
    </nav>
  );
}

function MobileSwitcher({
  weeks,
  active,
  newer,
  older,
  currentWeek,
  onGo,
}: {
  weeks: string[];
  active: string | undefined;
  newer: string | null;
  older: string | null;
  currentWeek: string | undefined;
  onGo: (date: string | null) => void;
}) {
  return (
    <div className="border-b border-rule lg:hidden">
      <div className="mx-auto flex h-14 max-w-[680px] items-center gap-2 px-4 sm:px-6">
        <Brand />
        <div className="flex-1" />
        <button
          type="button"
          className="btn px-2.5"
          disabled={!older}
          onClick={() => onGo(older)}
          aria-label="Previous week"
        >
          ‹
        </button>
        <label className="sr-only" htmlFor="week-switcher">
          Week
        </label>
        <select
          id="week-switcher"
          className="h-[34px] max-w-[40vw] min-w-0 rounded-sm border border-rule-strong bg-paper px-2 font-mono text-[13px]"
          value={active ?? ""}
          onChange={(e) => onGo(e.target.value)}
        >
          {(active && !weeks.includes(active)
            ? [active, ...weeks].toSorted().toReversed()
            : weeks
          ).map((d) => (
            <option key={d} value={d} aria-label={weekRange(d)}>
              {shortDay(d)} {yearOf(d)}
              {d === currentWeek ? " ●" : ""}
            </option>
          ))}
        </select>
        <button
          type="button"
          className="btn px-2.5"
          disabled={!newer}
          onClick={() => onGo(newer)}
          aria-label="Next week"
        >
          ›
        </button>
      </div>
    </div>
  );
}
