/** Tabs of the shared traveler "Yêu cầu của tôi" page at /services/requests. */
export type MyRequestsTab = 'stays' | 'Vehicle' | 'Restaurant';

export function parseMyRequestsTab(value: unknown): MyRequestsTab {
  return value === 'Vehicle' || value === 'Restaurant' ? value : 'stays';
}

/** Single entry point for every "Yêu cầu của tôi" link (stays, vehicle rental, restaurant). */
export function myRequestsHref(tab: MyRequestsTab, itineraryId?: number): string {
  const query = new URLSearchParams({ tab });
  if (itineraryId) query.set('itineraryId', String(itineraryId));
  return `/services/requests?${query}`;
}
