import { Link } from "@tanstack/react-router";
import { weekNumber, weekRange } from "../logic/format";
import { usePage } from "../logic/queries";
import { useSaveState } from "../logic/todos";
import type { Page } from "../logic/types";
import { FoldedMap } from "./illustrations";
import { NotesEditor } from "./NotesEditor";
import { SaveIndicator } from "./SaveIndicator";
import { Section } from "./Section";
import { TodoBoard } from "./TodoBoard";
import { ApiErrorNotice, SkeletonRows } from "./states";

export function WeekPage({ date, currentWeek }: { date: string; currentWeek: string }) {
  const isCurrent = date === currentWeek;
  const isFuture = date > currentWeek;
  const page = usePage(date, isCurrent);

  return (
    <article aria-labelledby="week-title">
      <header className="pb-2">
        <p className="flex items-center gap-2 font-mono text-[12.5px] text-ink-muted">
          <span>
            {date} · week {weekNumber(date)}
          </span>
          {isCurrent ? (
            <span className="inline-flex items-center gap-1.5 text-accent">
              <span aria-hidden="true" className="size-1.5 rounded-full bg-accent" />
              current
            </span>
          ) : (
            <span>{isFuture ? "· not open yet" : "· past"}</span>
          )}
        </p>
        <h1
          id="week-title"
          className={`mt-1 text-[26px] font-medium tracking-[-0.015em] ${isCurrent ? "" : "text-ink-muted"}`}
        >
          {weekRange(date)}
        </h1>
      </header>

      {page.isLoading ? (
        <SectionSkeletons />
      ) : page.error?.status === 404 ? (
        <Missing date={date} currentWeek={currentWeek} future={isFuture} />
      ) : page.error ? (
        <ApiErrorNotice
          error={page.error}
          onRetry={() => void page.refetch()}
          what="load this week"
        />
      ) : page.data ? (
        <PageBody page={page.data} past={!isCurrent} />
      ) : null}
    </article>
  );
}

function PageBody({ page, past }: { page: Page; past: boolean }) {
  const blank = page.priority.length === 0 && page.general.length === 0 && !page.notes.trim();
  return (
    <div className={past ? "text-ink/85" : ""}>
      {blank && !past && (
        <div className="mt-6 border-t border-rule pt-10 pb-4 text-center">
          <FoldedMap className="mx-auto text-ink" />
          <p className="mt-5">A blank week.</p>
          <p className="mx-auto mt-1 max-w-[42ch] text-sm text-ink-muted">
            Nothing carried over. Add a priority or two to start.
          </p>
        </div>
      )}
      <TodoBoard page={page} />
      <Section n={3} title="Notes" meta={<NotesMeta date={page.date} />}>
        <NotesEditor key={page.date} page={page} />
      </Section>
    </div>
  );
}

function NotesMeta({ date }: { date: string }) {
  return <SaveIndicator state={useSaveState(date, "notes")} />;
}

function Missing({
  date,
  currentWeek,
  future,
}: {
  date: string;
  currentWeek: string;
  future: boolean;
}) {
  return (
    <div className="mt-6 border-t border-rule py-10">
      <p>{future ? "This week hasn't started." : "No page for this week."}</p>
      <p className="mt-1 text-sm text-ink-muted">
        {future
          ? `It opens on Sunday ${date} (UTC).`
          : "Pages open when their week starts; skipped weeks aren't filled in later."}
      </p>
      <Link
        to="/week/$date"
        params={{ date: currentWeek }}
        className="mt-4 inline-block text-sm text-accent hover:underline"
      >
        Go to this week →
      </Link>
    </div>
  );
}

function SectionSkeletons() {
  return (
    <>
      <Section n={1} title="Priority">
        <SkeletonRows rows={2} />
      </Section>
      <Section n={2} title="General">
        <SkeletonRows rows={3} />
      </Section>
    </>
  );
}

/** Before we know which week it is: the page's shape, without a title. */
export function WeekLoading() {
  return (
    <div aria-busy="true" aria-label="Loading this week">
      <div className="h-4 w-40 rounded-sm bg-rule motion-safe:animate-pulse" />
      <div className="mt-3 h-7 w-64 rounded-sm bg-rule motion-safe:animate-pulse" />
      <SectionSkeletons />
    </div>
  );
}
