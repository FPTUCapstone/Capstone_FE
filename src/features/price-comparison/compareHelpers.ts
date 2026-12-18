/** The most items a Traveler can compare at once (TM-249). */
export const MAX_COMPARE = 3;

/** Compare at least this many items; one item has nothing to be compared with. */
export const MIN_COMPARE = 2;

/**
 * Positions of the lowest value. Values that are missing are ignored. Returns no position when fewer than
 * two values exist or when they are all equal, because nothing is cheaper than anything else then.
 */
export function cheapestIndexes(values: ReadonlyArray<number | null | undefined>): number[] {
  const known = values
    .map((value, index) => ({ value, index }))
    .filter((entry): entry is { value: number; index: number } =>
      typeof entry.value === 'number' && Number.isFinite(entry.value));
  if (known.length < MIN_COMPARE) return [];

  const lowest = Math.min(...known.map((entry) => entry.value));
  const highest = Math.max(...known.map((entry) => entry.value));
  if (lowest === highest) return [];

  return known.filter((entry) => entry.value === lowest).map((entry) => entry.index);
}
