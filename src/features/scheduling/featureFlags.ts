/**
 * UC-10 multi-day trips (2–4 days) creation entry on /plan.
 * Kept hidden by default while the backend Trips__Enabled flag is off on production.
 * Set NEXT_PUBLIC_MULTI_DAY_TRIPS_ENABLED=true (build-time) and redeploy to enable.
 */
export function isMultiDayTripsEnabled(
  value: string | undefined = process.env.NEXT_PUBLIC_MULTI_DAY_TRIPS_ENABLED,
): boolean {
  return value === 'true';
}
