const RECOMMENDATIONS_STALE_KEY = 'tripmate.recommendations.stale';

/**
 * Flags that the traveler's saved preferences changed so the next visit to
 * ExploreToursPage triggers POST /tour-recommendations/refresh instead of
 * rendering a stale GET snapshot.
 */
export function markTourRecommendationsStale(): void {
  try {
    if (typeof window !== 'undefined' && window.sessionStorage) {
      window.sessionStorage.setItem(RECOMMENDATIONS_STALE_KEY, '1');
    }
  } catch {
    // Ignore storage unavailability (SSR / private browsing).
  }
}

/**
 * Reads and clears the stale flag. Returns true at most once per preference update.
 */
export function consumeTourRecommendationsStale(): boolean {
  try {
    if (typeof window === 'undefined' || !window.sessionStorage) {
      return false;
    }
    const stale = window.sessionStorage.getItem(RECOMMENDATIONS_STALE_KEY) === '1';
    if (stale) {
      window.sessionStorage.removeItem(RECOMMENDATIONS_STALE_KEY);
    }
    return stale;
  } catch {
    return false;
  }
}
