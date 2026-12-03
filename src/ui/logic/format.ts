// Pure display logic for weeks and to-dos. No React, no fetching.
import { addWeeks } from "../../domain/week";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

const parts = (date: string) => {
  const d = new Date(`${date}T00:00:00Z`);
  return { day: d.getUTCDate(), month: MONTHS[d.getUTCMonth()]!, year: d.getUTCFullYear() };
};

/** "22 – 28 Nov 2026", "29 Nov – 5 Dec 2026", "27 Dec 2026 – 2 Jan 2027". */
export function weekRange(date: string): string {
  const a = parts(date);
  // Saturday: the day before the next week starts.
  const z = parts(
    new Date(Date.parse(`${addWeeks(date, 1)}T00:00:00Z`) - 86_400_000).toISOString().slice(0, 10),
  );
  if (a.year !== z.year) return `${a.day} ${a.month} ${a.year} – ${z.day} ${z.month} ${z.year}`;
  if (a.month !== z.month) return `${a.day} ${a.month} – ${z.day} ${z.month} ${z.year}`;
  return `${a.day} – ${z.day} ${z.month} ${z.year}`;
}

/** Browser tab title for a week. */
export const formatWeekTitle = (date: string) => `${weekRange(date)} · Quest Journal`;

/** "29 Nov": the ledger's short date, for `→ 29 Nov` and the index. */
export function shortDay(date: string): string {
  const { day, month } = parts(date);
  return `${day} ${month}`;
}

export const yearOf = (date: string) => parts(date).year;

/** ISO week number of the week that starts on this Sunday (its Monday decides). */
export function weekNumber(date: string): number {
  const monday = new Date(Date.parse(`${date}T00:00:00Z`) + 86_400_000);
  const thursday = new Date(monday.getTime() + 3 * 86_400_000);
  const jan1 = Date.UTC(thursday.getUTCFullYear(), 0, 1);
  return Math.floor((thursday.getTime() - jan1) / (7 * 86_400_000)) + 1;
}

/** Open to-dos across both sections, for the index. */
export const openCount = (s: { priority: { open: number }; general: { open: number } }) =>
  s.priority.open + s.general.open;

export type Inline =
  | { kind: "text"; text: string }
  | { kind: "strong" | "em" | "strike" | "code"; text: string }
  | { kind: "link"; text: string; href: string };

// Text inside a mark: escaped characters, or anything but the delimiter.
const inner = (delim: string) => String.raw`((?:\\.|[^${delim}\\])+)`;
const INLINE = new RegExp(
  [
    String.raw`\*\*${inner("*")}\*\*`,
    String.raw`__${inner("_")}__`,
    String.raw`\*${inner("*")}\*`,
    String.raw`_${inner("_")}_`,
    String.raw`~~${inner("~")}~~`,
    "`([^`]+)`",
    String.raw`\[${inner("\\]")}\]\(([^)\s]+)\)`,
    String.raw`(https?:\/\/[^\s)]+)`,
    // A backslash escape or an entity, as the editor writes them: `\*`, `\-`, `&lt;`.
    String.raw`\\([!-/:-@[-${"`"}{-~])`,
    "&(lt|gt|amp|quot|#39);",
  ].join("|"),
  "g",
);

const ENTITIES: Record<string, string> = { lt: "<", gt: ">", amp: "&", quot: '"', "#39": "'" };

/** Undoes Markdown escapes and the entities the editor writes. */
const unescape = (text: string) =>
  text
    .replace(/\\([!-/:-@[-`{-~])/g, "$1")
    .replace(/&(lt|gt|amp|quot|#39);/g, (_, e: string) => ENTITIES[e]!);

/**
 * Read-only rendering of a to-do's inline Markdown: bold, italic, strikethrough, code, links.
 * Not nested; the editor (milestone 4) owns full fidelity.
 */
export function parseInline(md: string): Inline[] {
  const out: Inline[] = [];
  let last = 0;
  // Adjacent plain text (including unescaped characters) joins into one run.
  const text = (t: string) => {
    const prev = out.at(-1);
    if (prev?.kind === "text") prev.text += t;
    else out.push({ kind: "text", text: t });
  };
  for (const m of md.matchAll(INLINE)) {
    if (m.index > last) text(md.slice(last, m.index));
    const [, b1, b2, i1, i2, s, c, lt, lh, url, esc, ent] = m;
    if (b1 ?? b2) out.push({ kind: "strong", text: unescape((b1 ?? b2)!) });
    else if (i1 ?? i2) out.push({ kind: "em", text: unescape((i1 ?? i2)!) });
    else if (s) out.push({ kind: "strike", text: unescape(s) });
    else if (c) out.push({ kind: "code", text: c });
    else if (lt && lh) out.push({ kind: "link", text: unescape(lt), href: lh });
    else if (url) out.push({ kind: "link", text: url, href: url });
    else if (esc) text(esc);
    else if (ent) text(ENTITIES[ent]!);
    last = m.index + m[0].length;
  }
  if (last < md.length) text(md.slice(last));
  return out;
}

/** Only http(s) and mailto links are rendered as links. */
export const safeHref = (href: string) => (/^(https?:|mailto:)/i.test(href) ? href : null);
