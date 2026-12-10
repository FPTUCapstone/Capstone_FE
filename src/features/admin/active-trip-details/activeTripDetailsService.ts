import { parseActiveTripDetail, type ActiveTripDetail } from './activeTripDetails';

export class ActiveTripDetailsError extends Error {
  constructor(public readonly status: number) {
    super('Unable to load the active trip details.');
    this.name = 'ActiveTripDetailsError';
  }
}

export async function fetchActiveTripDetails(
  tripId: string,
  signal?: AbortSignal,
): Promise<ActiveTripDetail> {
  let response: Response;
  try {
    response = await fetch(`/api/admin/trips/active/${encodeURIComponent(tripId)}`, {
      signal,
      credentials: 'same-origin',
      headers: { Accept: 'application/json' },
    });
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') throw error;
    throw new ActiveTripDetailsError(0);
  }
  const body: unknown = await response.json().catch(() => null);
  if (!response.ok) throw new ActiveTripDetailsError(response.status);
  try {
    return parseActiveTripDetail(body);
  } catch {
    throw new ActiveTripDetailsError(0);
  }
}

export async function exportActiveTripSummary(
  tripId: string,
): Promise<{ blob: Blob; filename: string }> {
  let response: Response;
  try {
    response = await fetch(`/api/admin/trips/active/${encodeURIComponent(tripId)}/export`, {
      credentials: 'same-origin',
      headers: { Accept: 'text/csv' },
    });
  } catch {
    throw new ActiveTripDetailsError(0);
  }
  if (!response.ok) throw new ActiveTripDetailsError(response.status);
  const blob = await response.blob();
  const disposition = response.headers.get('content-disposition') ?? '';
  const match = disposition.match(/filename="?([^"]+)"?/i);
  return {
    blob,
    filename: match?.[1] ?? `trip-summary-${tripId}.csv`,
  };
}
