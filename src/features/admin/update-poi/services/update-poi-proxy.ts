import 'server-only';
import { cookies } from 'next/headers';
import { fetchBackend } from '@/lib/server/backend';
import { maxPoiPhotoBatchBytes, validatePoiPhotos } from '@/features/admin/create-poi/services/poi-contract';
import {
  ADMIN_ACCESS_TOKEN_COOKIE,
  clearAdminSession,
  isSameOriginRequest,
  jsonNoStore,
  verifyAdminSessionFromCookies,
} from '@/lib/server/adminSession';

const accessRequired = (status: 401 | 403) => jsonNoStore({ errorCode: 'POI_MANAGEMENT_ACCESS_REQUIRED' }, status);
const unavailable = () => jsonNoStore({ errorCode: 'POI.Unavailable' }, 503);
const notFound = () => jsonNoStore({ errorCode: 'Poi.NotFound' }, 404);

// ProblemDetails fields the FE needs. Everything else (traceId, detail, stack) is dropped.
const KEPT_KEYS = [
  'errorCode', 'messageCode', 'errors', 'existingPoiId',
  'activeItinerariesCount', 'activeRoutesCount', 'openCommercialBookingsCount', 'referenceSnapshotToken',
  'hasProviderLink', 'commercialServiceCount',
] as const;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

function pickMetadata(body: unknown): Record<string, unknown> {
  if (!isRecord(body)) return {};
  return Object.fromEntries(KEPT_KEYS.filter((key) => key in body).map((key) => [key, body[key]]));
}

type Authorized = { token: string } | { response: Response };

async function authorize(adminOnly = false): Promise<Authorized> {
  const cookieStore = await cookies();
  const token = cookieStore.get(ADMIN_ACCESS_TOKEN_COOKIE)?.value;
  if (!token) return { response: accessRequired(401) };
  const session = verifyAdminSessionFromCookies(cookieStore);
  if (!session) return { response: clearAdminSession(accessRequired(401)) };
  if (adminOnly && session.role !== 'Administrator') return { response: accessRequired(403) };
  if (session.role !== 'Administrator' && session.role !== 'Staff') return { response: accessRequired(403) };
  return { token };
}

const validId = (id: string) => /^[1-9]\d{0,17}$/.test(id);

/**
 * `updatedAtUtc` is an opaque 7-digit string: bodies are only JSON-parsed and re-serialised,
 * never converted to Date or number, so the string survives byte for byte.
 */
async function forward(path: string, token: string, method: 'GET' | 'PUT' | 'POST' | 'DELETE', request: Request, body?: string | FormData): Promise<Response> {
  try {
    const upstream = await fetchBackend(path, {
      method,
      headers: { Authorization: `Bearer ${token}`, ...(typeof body === 'string' ? { 'Content-Type': 'application/json' } : {}) },
      body,
      signal: request.signal,
    }, body instanceof FormData ? 90000 : undefined);
    if (upstream.status === 401) return clearAdminSession(accessRequired(401));
    if (upstream.status === 403) return accessRequired(403);
    const parsed: unknown = await upstream.json().catch(() => null);
    if (upstream.status === 200) return isRecord(parsed) ? jsonNoStore(parsed) : unavailable();
    if (upstream.status === 400 || upstream.status === 404 || upstream.status === 409) {
      return jsonNoStore(pickMetadata(parsed), upstream.status);
    }
    return unavailable();
  } catch {
    return unavailable();
  }
}

export async function proxyGuide(request: Request, id: string, operation?: { revisionId: string; action: string }) {
  if (request.method !== 'GET' && !isSameOriginRequest(request)) return accessRequired(403);
  const auth = await authorize(Boolean(operation));
  if ('response' in auth) return auth.response;
  if (!validId(id) || (operation && (!validId(operation.revisionId) ||
    !['publish', 'restore'].includes(operation.action)))) return notFound();
  const path = '/api/v1/admin/pois/' + id + '/guide';
  if (!operation && request.method === 'GET') return forward(path, auth.token, 'GET', request);
  if (!request.headers.get('content-type')?.toLowerCase().startsWith('application/json')) return jsonNoStore({}, 415);
  const data: unknown = await request.json().catch(() => null);
  if (!isRecord(data)) return jsonNoStore({}, 400);
  const { expectedVersion, expectedUpdatedAtUtc, payload, evidence } = data;
  const guard = { expectedVersion, expectedUpdatedAtUtc };
  return operation
    ? forward(path + '/' + operation.revisionId + '/' + operation.action, auth.token, 'POST', request, JSON.stringify(guard))
    : forward(path, auth.token, 'PUT', request, JSON.stringify({ ...guard, payload, evidence }));
}

const validDate = (date: string) => /^\d{4}-\d{2}-\d{2}$/.test(date);

/** Special days of a POI (UC-52 batch D): list, add or replace one date, remove one date. */
export async function proxyOpeningExceptions(request: Request, id: string, date?: string): Promise<Response> {
  if (request.method !== 'GET' && !isSameOriginRequest(request)) return accessRequired(403);
  const auth = await authorize();
  if ('response' in auth) return auth.response;
  if (!validId(id) || (date !== undefined && !validDate(date))) return notFound();
  const path = `/api/v1/admin/pois/${id}/opening-exceptions`;
  if (date === undefined) return forward(path, auth.token, 'GET', request);
  if (request.method === 'DELETE') return forward(`${path}/${date}`, auth.token, 'DELETE', request);
  if (!request.headers.get('content-type')?.toLowerCase().startsWith('application/json')) return jsonNoStore({}, 415);
  const data: unknown = await request.json().catch(() => null);
  if (!isRecord(data)) return jsonNoStore({}, 400);
  // Forward only the contract fields.
  const body = {
    isClosed: data.isClosed === true,
    openTime: data.openTime ?? null,
    closeTime: data.closeTime ?? null,
    note: data.note ?? null,
  };
  return forward(`${path}/${date}`, auth.token, 'PUT', request, JSON.stringify(body));
}

export async function proxyPoiDetail(request: Request, id: string): Promise<Response> {
  const auth = await authorize();
  if ('response' in auth) return auth.response;
  if (!validId(id)) return notFound();
  return forward(`/api/v1/admin/pois/${id}`, auth.token, 'GET', request);
}

/** Contact details (phone, website) have their own endpoint so the full-replace update never clears them. */
export async function proxyPoiContactUpdate(request: Request, id: string): Promise<Response> {
  if (!isSameOriginRequest(request)) return jsonNoStore({ title: 'Request origin is not allowed.' }, 403);
  const auth = await authorize();
  if ('response' in auth) return auth.response;
  if (!validId(id)) return notFound();
  if (!request.headers.get('content-type')?.toLowerCase().startsWith('application/json')) {
    return jsonNoStore({ title: 'JSON content is required.' }, 415);
  }
  let parsed: unknown;
  try { parsed = await request.json(); } catch { return jsonNoStore({ title: 'Invalid JSON.' }, 400); }
  if (!isRecord(parsed)) return jsonNoStore({ title: 'Invalid JSON.' }, 400);
  const maps = parsed.googleMaps;
  if (maps !== undefined && (!isRecord(maps) || !('url' in maps) || !('placeId' in maps))) {
    return jsonNoStore({ title: 'Invalid Google Maps fields.' }, 400);
  }
  const body = {
    ...(isRecord(maps) ? { googleMaps: { url: maps.url, placeId: maps.placeId } } : {}),
    phoneNumber: parsed.phoneNumber ?? null,
    websiteUrl: parsed.websiteUrl ?? null,
    expectedUpdatedAtUtc: parsed.expectedUpdatedAtUtc ?? null,
  };
  return forward(`/api/v1/admin/pois/${id}/contact`, auth.token, 'PUT', request, JSON.stringify(body));
}

/** Visiting tips have their own endpoint so the full-replace update never clears them. */
export async function proxyPoiVisitTipsUpdate(request: Request, id: string): Promise<Response> {
  if (!isSameOriginRequest(request)) return jsonNoStore({ title: 'Request origin is not allowed.' }, 403);
  const auth = await authorize();
  if ('response' in auth) return auth.response;
  if (!validId(id)) return notFound();
  if (!request.headers.get('content-type')?.toLowerCase().startsWith('application/json')) {
    return jsonNoStore({ title: 'JSON content is required.' }, 415);
  }
  let parsed: unknown;
  try { parsed = await request.json(); } catch { return jsonNoStore({ title: 'Invalid JSON.' }, 400); }
  if (!isRecord(parsed)) return jsonNoStore({ title: 'Invalid JSON.' }, 400);
  // Forward only the two contract fields.
  const body = {
    visitTips: parsed.visitTips ?? null,
    expectedUpdatedAtUtc: parsed.expectedUpdatedAtUtc ?? null,
  };
  return forward(`/api/v1/admin/pois/${id}/visit-tips`, auth.token, 'PUT', request, JSON.stringify(body));
}

export async function proxyPoiUpdate(request: Request, id: string): Promise<Response> {
  if (!isSameOriginRequest(request)) return jsonNoStore({ title: 'Request origin is not allowed.' }, 403);
  const auth = await authorize();
  if ('response' in auth) return auth.response;
  if (!validId(id)) return notFound();
  if (request.headers.get('content-type')?.toLowerCase().startsWith('multipart/form-data;')) {
    const invalid = () => jsonNoStore({ errorCode: 'Poi.InvalidPhoto' }, 400);
    if (Number(request.headers.get('content-length')) > maxPoiPhotoBatchBytes + 64 * 1024) return invalid();
    let form: FormData;
    try { form = await request.formData(); } catch { return invalid(); }
    const photos = form.getAll('photos');
    const photoFiles = photos.filter((photo): photo is File => typeof photo !== 'string');
    // The replacement count depends on persisted photos, so the backend remains authoritative.
    if (photos.some(photo => typeof photo === 'string') ||
        validatePoiPhotos(photoFiles, photoFiles.length)) return invalid();
    let poi: unknown;
    try { poi = JSON.parse(String(form.get('poi'))); } catch { return invalid(); }
    if (!isRecord(poi)) return invalid();
    return forward(`/api/v1/admin/pois/${id}/with-photos`, auth.token, 'PUT', request, form);
  }
  if (!request.headers.get('content-type')?.toLowerCase().startsWith('application/json')) {
    return jsonNoStore({ title: 'JSON content is required.' }, 415);
  }
  let parsed: unknown;
  try { parsed = await request.json(); } catch { return jsonNoStore({ title: 'Invalid JSON.' }, 400); }
  if (!isRecord(parsed)) return jsonNoStore({ title: 'Invalid JSON.' }, 400);
  return forward(`/api/v1/admin/pois/${id}`, auth.token, 'PUT', request, JSON.stringify(parsed));
}
