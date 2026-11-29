import type { AdminPoiDetail, UpdatePoiRequest, UpdatePoiResult } from '../types/update-poi';

export type UpdatePoiErrorKind =
  | 'validation' | 'unauthenticated' | 'forbidden' | 'poiNotFound' | 'referenceNotFound'
  | 'inactive' | 'stale' | 'categoryBlocked' | 'duplicate' | 'referenceMismatch'
  | 'unavailable' | 'unconfirmed';

export interface ReferenceMismatchInfo {
  activeItinerariesCount: number;
  activeRoutesCount: number;
  openCommercialBookingsCount: number;
  /** SRS MSG194 has a single {Reference_Count}; the sum of the three BE counts (pending PM confirmation). */
  total: number;
  referenceSnapshotToken: string;
}

// Messages are chosen by errorCode / status, never from the (generic) ProblemDetails title.
const MESSAGES: Record<UpdatePoiErrorKind, string> = {
  validation: 'Some fields need attention. Review the highlighted fields.',
  unauthenticated: 'Your session has expired. Sign in again to continue.',
  forbidden: 'You do not have permission to access this function.',
  poiNotFound: 'This point of interest no longer exists.',
  referenceNotFound: 'The selected category or tags are no longer available. Reload the catalogue and review your selections.',
  inactive: 'This point of interest is inactive and can no longer be edited.',
  stale: 'This point of interest was changed by someone else since you opened it. Your draft is kept; load the latest version to continue.',
  categoryBlocked: 'The category cannot be changed because this point of interest has provider or commercial service data.',
  duplicate: 'Another active point of interest has the same name and location.',
  referenceMismatch: 'The point of interest is referenced by itineraries, routes or bookings.',
  unavailable: 'TripMate is temporarily unable to process your request. Please check your connection and try again.',
  unconfirmed: 'The result could not be confirmed. Reload the point of interest to check whether it was saved before trying again.',
};

export class UpdatePoiApiError extends Error {
  existingPoiId?: number;
  references?: ReferenceMismatchInfo;
  hasProviderLink?: boolean;
  commercialServiceCount?: number;
  errors: Record<string, string[]> = {};

  constructor(public kind: UpdatePoiErrorKind, public status: number) {
    super(MESSAGES[kind]);
  }
}

const record = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null;
const count = (value: unknown): value is number => typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;

function classify(status: number, body: unknown): UpdatePoiApiError {
  const code = record(body) && typeof body.errorCode === 'string' ? body.errorCode : undefined;
  const make = (kind: UpdatePoiErrorKind) => new UpdatePoiApiError(kind, status);
  if (status >= 500) return make('unavailable');
  if (status === 401) return make('unauthenticated');
  if (status === 403) return make('forbidden');
  if (status === 400) {
    const error = make('validation');
    if (record(body) && record(body.errors)) {
      for (const [key, messages] of Object.entries(body.errors)) {
        if (Array.isArray(messages) && messages.every((m) => typeof m === 'string')) error.errors[key] = messages;
      }
    }
    return error;
  }
  if (status === 404) {
    if (code === 'Poi.NotFound') return make('poiNotFound');
    if (code === 'Poi.ReferenceNotFound') return make('referenceNotFound');
    return make('unconfirmed');
  }
  if (status === 409 && record(body)) {
    if (code === 'Poi.Inactive') return make('inactive');
    if (code === 'Poi.StaleVersion') return make('stale');
    if (code === 'Poi.CategoryChangeBlocked') {
      const error = make('categoryBlocked');
      if (typeof body.hasProviderLink === 'boolean') error.hasProviderLink = body.hasProviderLink;
      if (count(body.commercialServiceCount)) error.commercialServiceCount = body.commercialServiceCount;
      return error;
    }
    if (code === 'Poi.PossibleDuplicate') {
      const error = make('duplicate');
      if (count(body.existingPoiId) && body.existingPoiId > 0) error.existingPoiId = body.existingPoiId;
      return error;
    }
    if (code === 'POI.ReferenceMismatch') {
      const { activeItinerariesCount: a, activeRoutesCount: r, openCommercialBookingsCount: b, referenceSnapshotToken: token } = body;
      // Without the counts and a token the MSG194 flow cannot be completed safely: do not invent them.
      if (!count(a) || !count(r) || !count(b) || typeof token !== 'string' || !token) return make('unconfirmed');
      const error = make('referenceMismatch');
      error.references = { activeItinerariesCount: a, activeRoutesCount: r, openCommercialBookingsCount: b, total: a + r + b, referenceSnapshotToken: token };
      return error;
    }
  }
  return make('unconfirmed');
}

async function call(path: string, init?: RequestInit): Promise<unknown> {
  let response: Response;
  try {
    response = await fetch(path, { ...init, cache: 'no-store', credentials: 'same-origin', signal: init?.signal ?? AbortSignal.timeout(30000) });
  } catch {
    throw new UpdatePoiApiError('unconfirmed', 0);
  }
  const body: unknown = await response.json().catch(() => null);
  if (!response.ok) throw classify(response.status, body);
  return body;
}

function isDetail(value: unknown): value is AdminPoiDetail {
  if (!record(value)) return false;
  const links = value.commercialLinks;
  const refs = value.references;
  return count(value.id) && typeof value.name === 'string' && typeof value.categoryId === 'number'
    && typeof value.updatedAtUtc === 'string' && value.updatedAtUtc !== ''
    && (value.status === 'Active' || value.status === 'Inactive')
    && Array.isArray(value.openingHours) && Array.isArray(value.tagIds)
    && record(links) && typeof links.hasProviderLink === 'boolean' && count(links.commercialServiceCount)
    && record(refs) && count(refs.activeItinerariesCount) && count(refs.activeRoutesCount)
    && count(refs.openCommercialBookingsCount) && typeof refs.referenceSnapshotToken === 'string';
}

export async function loadPoiDetail(id: string, signal?: AbortSignal): Promise<AdminPoiDetail> {
  const body = await call(`/api/admin/pois/${encodeURIComponent(id)}`, { signal });
  if (!isDetail(body)) throw new UpdatePoiApiError('unconfirmed', 502);
  return body;
}

export async function submitPoiUpdate(id: string, request: UpdatePoiRequest): Promise<UpdatePoiResult> {
  const body = await call(`/api/admin/pois/${encodeURIComponent(id)}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(request),
  });
  if (!record(body) || typeof body.messageCode !== 'string' || !Array.isArray(body.changedFields) || !isDetail(body.poi)) {
    throw new UpdatePoiApiError('unconfirmed', 502);
  }
  return body as unknown as UpdatePoiResult;
}
