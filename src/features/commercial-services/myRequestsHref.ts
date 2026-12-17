/** Tabs of the shared traveler "Yêu cầu của tôi" page at /services/requests. */
export type MyRequestsTab = 'stays' | 'Vehicle' | 'Restaurant';

export function parseMyRequestsTab(value: unknown): MyRequestsTab {
  return value === 'Vehicle' || value === 'Restaurant' ? value : 'stays';
}

/**
 * Single entry point for every "Yêu cầu của tôi" link (stays, vehicle rental, restaurant).
 * TM-253: `bookingId` opens one service booking; the page moves to that booking's tab on its own.
 */
export function myRequestsHref(tab: MyRequestsTab | undefined, itineraryId?: number, bookingId?: number): string {
  const query = new URLSearchParams();
  if (tab) query.set('tab', tab);
  if (itineraryId) query.set('itineraryId', String(itineraryId));
  if (bookingId) query.set('booking', String(bookingId));
  return `/services/requests?${query}`;
}
