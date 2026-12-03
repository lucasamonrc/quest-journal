import { generateKeyBetween } from "fractional-indexing";

/**
 * Sort key strictly between two neighbours (either may be missing for the ends of a list).
 * Keys are plain strings that sort lexicographically, so reordering touches one row.
 */
export function positionBetween(before: string | null, after: string | null): string {
  return generateKeyBetween(before, after);
}

/** Sort key after the current last item (or the first key for an empty list). */
export function positionAfterLast(last: string | null): string {
  return generateKeyBetween(last, null);
}
