// Moving between weeks. Pages can have gaps (skipped weeks), so "previous" means the
// nearest older page that exists, and "next" the nearest newer one.

/** Dates of every page plus the current week (which opens on visit), newest first. */
export function weekList(pageDates: string[], currentWeek: string | undefined): string[] {
  const all = new Set(pageDates);
  if (currentWeek) all.add(currentWeek);
  return [...all].toSorted().toReversed();
}

export function neighbors(weeks: string[], date: string) {
  const newer = weeks.findLast((d) => d > date) ?? null;
  const older = weeks.find((d) => d < date) ?? null;
  return { newer, older };
}
