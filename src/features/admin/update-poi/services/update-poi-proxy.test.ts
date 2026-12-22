// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ADMIN_POI_DETAIL_JSON, UPDATED_AT_VERBATIM } from '../fixtures/admin-poi-detail.fixture';

const { cookiesMock, fetchBackendMock } = vi.hoisted(() => ({ cookiesMock: vi.fn(), fetchBackendMock: vi.fn() }));

vi.mock('server-only', () => ({}));
vi.mock('next/headers', () => ({ cookies: cookiesMock }));
vi.mock('@/lib/server/backend', () => ({ fetchBackend: fetchBackendMock }));

import {
  ADMIN_ACCESS_TOKEN_COOKIE,
  ADMIN_SESSION_SEAL_COOKIE,
  ADMIN_SESSION_SECRET_ENV,
  createAdminSessionSeal,
} from '@/lib/server/adminSession';
import {
  proxyGuide,
  proxyOpeningExceptions,
  proxyPoiContactUpdate,
  proxyPoiDetail,
  proxyPoiUpdate,
  proxyPoiVisitTipsUpdate,
} from './update-poi-proxy';

const SECRET = Buffer.from('0123456789abcdef0123456789abcdef', 'utf8').toString('base64url');
const URL_ = 'http://localhost:3001/api/admin/pois/42';

function cookiesFor(role: 'Administrator' | 'Staff') {
  const token = `${role.toLowerCase()}-token`;
  const seal = createAdminSessionSeal({ token, role, expiresAt: new Date(Date.now() + 600000), secret: SECRET })!;
  return { get: (name: string) => (name === ADMIN_ACCESS_TOKEN_COOKIE ? { value: token } : name === ADMIN_SESSION_SEAL_COOKIE ? { value: seal.seal } : undefined) };
}
const put = (body: unknown, headers: Record<string, string> = { origin: 'http://localhost:3001', 'content-type': 'application/json' }) =>
  new Request(URL_, { method: 'PUT', headers, body: typeof body === 'string' ? body : JSON.stringify(body) });
const upstream = (body: unknown, status: number) => new Response(typeof body === 'string' ? body : JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

let previous: string | undefined;
beforeEach(() => {
  vi.clearAllMocks();
  previous = process.env[ADMIN_SESSION_SECRET_ENV];
  process.env[ADMIN_SESSION_SECRET_ENV] = SECRET;
  cookiesMock.mockResolvedValue(cookiesFor('Staff'));
});
afterEach(() => {
  if (previous === undefined) delete process.env[ADMIN_SESSION_SECRET_ENV]; else process.env[ADMIN_SESSION_SECRET_ENV] = previous;
});

describe('guide permissions and concurrency', () => {
  const action = { revisionId: '12', action: 'publish' };
  const guard = { expectedUpdatedAtUtc: UPDATED_AT_VERBATIM, expectedVersion: 'v1' };

  it('blocks foreign origins, staff publication and invalid paths before forwarding', async () => {
    expect((await proxyGuide(put({}, { origin: 'https://example.org' }), '42')).status).toBe(403);
    expect((await proxyGuide(put(guard), '42', action)).status).toBe(403);
    cookiesMock.mockResolvedValue(cookiesFor('Administrator'));
    expect((await proxyGuide(put(guard), '42', { ...action, action: '../restore' })).status).toBe(404);
    expect(fetchBackendMock).not.toHaveBeenCalled();
  });

  it('only sends version guards on restore and sanitizes conflicts', async () => {
    cookiesMock.mockResolvedValue(cookiesFor('Administrator'));
    fetchBackendMock.mockResolvedValue(upstream({ errorCode: 'Poi.StaleVersion', detail: 'private' }, 409));
    const result = await proxyGuide(put({ ...guard, payload: {}, reviewerId: 5 }), '42', { ...action, action: 'restore' });
    expect(result.status).toBe(409);
    expect(await result.json()).toEqual({ errorCode: 'Poi.StaleVersion' });
    const [path, init] = fetchBackendMock.mock.calls[0];
    expect(path).toBe('/api/v1/admin/pois/42/guide/12/restore');
    expect(init.method).toBe('POST');
    expect(JSON.parse(init.body)).toEqual(guard);
  });
});

describe('proxyPoiContactUpdate (PUT /contact)', () => {
  it('only forwards the two map fields and requires both keys for a replacement', async () => {
    expect((await proxyPoiContactUpdate(put({ googleMaps: { placeId: null } }), '42')).status).toBe(400);
    expect(fetchBackendMock).not.toHaveBeenCalled();
    fetchBackendMock.mockResolvedValue(upstream(ADMIN_POI_DETAIL_JSON, 200));
    const googleMaps = { url: 'https://www.google.com/maps?cid=123', placeId: null };
    await proxyPoiContactUpdate(put({ googleMaps: { ...googleMaps, sourceUrl: 'private' } }), '42');
    expect(JSON.parse(fetchBackendMock.mock.calls[0][1].body).googleMaps).toEqual(googleMaps);
  });
  it('forwards only the contact fields to the contact endpoint with the bearer token', async () => {
    fetchBackendMock.mockResolvedValue(upstream(ADMIN_POI_DETAIL_JSON, 200));
    const response = await proxyPoiContactUpdate(
      put({ phoneNumber: '0236 3822 456', websiteUrl: 'https://a.vn/', expectedUpdatedAtUtc: UPDATED_AT_VERBATIM, name: 'injected' }),
      '42',
    );
    expect(response.status).toBe(200);
    expect(fetchBackendMock.mock.calls[0][0]).toBe('/api/v1/admin/pois/42/contact');
    expect(fetchBackendMock.mock.calls[0][1].method).toBe('PUT');
    expect(fetchBackendMock.mock.calls[0][1].headers.Authorization).toBe('Bearer staff-token');
    expect(JSON.parse(fetchBackendMock.mock.calls[0][1].body)).toEqual({
      phoneNumber: '0236 3822 456', websiteUrl: 'https://a.vn/', expectedUpdatedAtUtc: UPDATED_AT_VERBATIM,
    });
  });

  it('rejects a cross-origin request and a request without a session before the backend', async () => {
    expect((await proxyPoiContactUpdate(put({}, { origin: 'https://evil.example', 'content-type': 'application/json' }), '42')).status).toBe(403);
    cookiesMock.mockResolvedValue({ get: () => undefined });
    expect((await proxyPoiContactUpdate(put({}), '42')).status).toBe(401);
    expect(fetchBackendMock).not.toHaveBeenCalled();
  });

  it('passes the stale-version code through and drops backend internals', async () => {
    fetchBackendMock.mockResolvedValue(upstream({ errorCode: 'Poi.StaleVersion', traceId: 'abc', detail: 'sql' }, 409));
    const response = await proxyPoiContactUpdate(put({ expectedUpdatedAtUtc: UPDATED_AT_VERBATIM }), '42');
    expect(response.status).toBe(409);
    expect(await response.json()).toEqual({ errorCode: 'Poi.StaleVersion' });
  });
});

describe('proxyPoiVisitTipsUpdate (PUT /visit-tips)', () => {
  it('forwards only the tips fields to the visit-tips endpoint with the bearer token', async () => {
    fetchBackendMock.mockResolvedValue(upstream(ADMIN_POI_DETAIL_JSON, 200));
    const response = await proxyPoiVisitTipsUpdate(
      put({ visitTips: 'Đi buổi sáng.', expectedUpdatedAtUtc: UPDATED_AT_VERBATIM, name: 'injected' }),
      '42',
    );
    expect(response.status).toBe(200);
    expect(fetchBackendMock.mock.calls[0][0]).toBe('/api/v1/admin/pois/42/visit-tips');
    expect(fetchBackendMock.mock.calls[0][1].headers.Authorization).toBe('Bearer staff-token');
    expect(JSON.parse(fetchBackendMock.mock.calls[0][1].body)).toEqual({
      visitTips: 'Đi buổi sáng.', expectedUpdatedAtUtc: UPDATED_AT_VERBATIM,
    });
  });

  it('rejects a cross-origin request and a request without a session before the backend', async () => {
    expect((await proxyPoiVisitTipsUpdate(put({}, { origin: 'https://evil.example', 'content-type': 'application/json' }), '42')).status).toBe(403);
    cookiesMock.mockResolvedValue({ get: () => undefined });
    expect((await proxyPoiVisitTipsUpdate(put({}), '42')).status).toBe(401);
    expect(fetchBackendMock).not.toHaveBeenCalled();
  });
});

describe('proxyOpeningExceptions (UC-52 batch D)', () => {
  const list = { items: [{ date: '2027-02-06', isClosed: true, openTime: null, closeTime: null, note: 'Tết' }] };

  it('lists, saves only the contract fields, and deletes one date', async () => {
    fetchBackendMock.mockResolvedValue(upstream(list, 200));
    expect((await proxyOpeningExceptions(new Request(`${URL_}/opening-exceptions`), '42')).status).toBe(200);
    expect(fetchBackendMock.mock.calls[0][0]).toBe('/api/v1/admin/pois/42/opening-exceptions');

    fetchBackendMock.mockResolvedValue(upstream(list, 200));
    await proxyOpeningExceptions(put({ isClosed: true, note: 'Tết', poiId: 999 }), '42', '2027-02-06');
    expect(fetchBackendMock.mock.calls[1][0]).toBe('/api/v1/admin/pois/42/opening-exceptions/2027-02-06');
    expect(JSON.parse(fetchBackendMock.mock.calls[1][1].body)).toEqual({ isClosed: true, openTime: null, closeTime: null, note: 'Tết' });

    fetchBackendMock.mockResolvedValue(upstream({ items: [] }, 200));
    const removed = new Request(`${URL_}/opening-exceptions/2027-02-06`, { method: 'DELETE', headers: { origin: 'http://localhost:3001' } });
    expect((await proxyOpeningExceptions(removed, '42', '2027-02-06')).status).toBe(200);
    expect(fetchBackendMock.mock.calls[2][1].method).toBe('DELETE');
  });

  it('rejects a malformed date, a foreign origin and a missing session before the backend', async () => {
    expect((await proxyOpeningExceptions(put({ isClosed: true }), '42', '06-02-2027')).status).toBe(404);
    expect((await proxyOpeningExceptions(put({}, { origin: 'https://evil.example', 'content-type': 'application/json' }), '42', '2027-02-06')).status).toBe(403);
    cookiesMock.mockResolvedValue({ get: () => undefined });
    expect((await proxyOpeningExceptions(new Request(`${URL_}/opening-exceptions`), '42')).status).toBe(401);
    expect(fetchBackendMock).not.toHaveBeenCalled();
  });
});

describe('proxyPoiDetail (GET)', () => {
  it.each(['Staff', 'Administrator'] as const)('lets %s read, forwards the bearer token and keeps updatedAtUtc verbatim', async (role) => {
    cookiesMock.mockResolvedValue(cookiesFor(role));
    fetchBackendMock.mockResolvedValue(upstream(ADMIN_POI_DETAIL_JSON, 200));
    const response = await proxyPoiDetail(new Request(URL_), '42');
    expect(response.status).toBe(200);
    expect(response.headers.get('Cache-Control')).toBe('no-store');
    expect(fetchBackendMock.mock.calls[0][0]).toBe('/api/v1/admin/pois/42');
    expect(fetchBackendMock.mock.calls[0][1].headers.Authorization).toBe(`Bearer ${role.toLowerCase()}-token`);
    expect((await response.json()).updatedAtUtc).toBe(UPDATED_AT_VERBATIM);
  });

  it('returns 401 without a session and never calls the backend', async () => {
    cookiesMock.mockResolvedValue({ get: () => undefined });
    expect((await proxyPoiDetail(new Request(URL_), '42')).status).toBe(401);
    expect(fetchBackendMock).not.toHaveBeenCalled();
  });

  it.each(['abc', '0', '-1', '42/../x', '9'.repeat(30)])('treats invalid id %s as not found without calling the backend', async (id) => {
    const response = await proxyPoiDetail(new Request(URL_), id);
    expect(response.status).toBe(404);
    expect((await response.json()).errorCode).toBe('Poi.NotFound');
    expect(fetchBackendMock).not.toHaveBeenCalled();
  });

  it('maps backend 403 to the access-required code and 5xx to a 503 POI.Unavailable', async () => {
    fetchBackendMock.mockResolvedValueOnce(upstream({ title: 'generic' }, 403));
    const forbidden = await proxyPoiDetail(new Request(URL_), '42');
    expect(forbidden.status).toBe(403);
    expect((await forbidden.json()).errorCode).toBe('POI_MANAGEMENT_ACCESS_REQUIRED');
    fetchBackendMock.mockResolvedValueOnce(upstream({ detail: 'sql stack' }, 500));
    const down = await proxyPoiDetail(new Request(URL_), '42');
    expect(down.status).toBe(503);
    expect(JSON.stringify(await down.json())).not.toContain('sql');
  });

  it('passes through Poi.NotFound', async () => {
    fetchBackendMock.mockResolvedValue(upstream({ errorCode: 'Poi.NotFound', title: 'x' }, 404));
    const response = await proxyPoiDetail(new Request(URL_), '42');
    expect(response.status).toBe(404);
    expect((await response.json()).errorCode).toBe('Poi.NotFound');
  });

  it('503s when the backend returns a body that is not an object', async () => {
    fetchBackendMock.mockResolvedValue(upstream('not json', 200));
    expect((await proxyPoiDetail(new Request(URL_), '42')).status).toBe(503);
  });
});

describe('proxyPoiUpdate (PUT)', () => {
  it('forwards authenticated same-origin multipart updates to with-photos without JSON content-type', async () => {
    const data = new FormData();
    data.set('poi', JSON.stringify({ expectedUpdatedAtUtc: UPDATED_AT_VERBATIM, retainedPhotoIds: [] }));
    data.append('photos', new File(['image'], 'beach.jpg', { type: 'image/jpeg' }));
    fetchBackendMock.mockResolvedValue(upstream({ messageCode: 'MSG192', poi: JSON.parse(ADMIN_POI_DETAIL_JSON) }, 200));
    const response = await proxyPoiUpdate(new Request(URL_, { method: 'PUT', headers: { origin: 'http://localhost:3001' }, body: data }), '42');
    expect(response.status).toBe(200);
    const [path, init] = fetchBackendMock.mock.calls[0];
    expect(path).toBe('/api/v1/admin/pois/42/with-photos');
    expect(init.body).toBeInstanceOf(FormData);
    expect(init.headers['Content-Type']).toBeUndefined();
    expect(JSON.parse(init.body.get('poi')).expectedUpdatedAtUtc).toBe(UPDATED_AT_VERBATIM);
    expect(init.body.getAll('photos')).toHaveLength(1);
  });

  it('forwards five valid replacement photos so the backend can apply its context-aware limit', async () => {
    const data = new FormData();
    data.set('poi', JSON.stringify({ expectedUpdatedAtUtc: UPDATED_AT_VERBATIM, retainedPhotoIds: [] }));
    for (let index = 1; index <= 5; index++) {
      data.append('photos', new File(['image'], `beach-${index}.jpg`, { type: 'image/jpeg' }));
    }
    fetchBackendMock.mockResolvedValue(upstream({ messageCode: 'MSG192', poi: JSON.parse(ADMIN_POI_DETAIL_JSON) }, 200));

    const response = await proxyPoiUpdate(new Request(URL_, { method: 'PUT', headers: { origin: 'http://localhost:3001' }, body: data }), '42');

    expect(response.status).toBe(200);
    const [path, init] = fetchBackendMock.mock.calls[0];
    expect(path).toBe('/api/v1/admin/pois/42/with-photos');
    expect(init.body.getAll('photos')).toHaveLength(5);
  });

  it('rejects invalid image types before forwarding multipart updates', async () => {
    const data = new FormData();
    data.set('poi', '{}');
    data.append('photos', new File(['text'], 'bad.txt', { type: 'text/plain' }));
    const response = await proxyPoiUpdate(new Request(URL_, { method: 'PUT', headers: { origin: 'http://localhost:3001' }, body: data }), '42');
    expect(response.status).toBe(400);
    expect(fetchBackendMock).not.toHaveBeenCalled();
  });

  it('checks origin and session before accepting photo uploads', async () => {
    const data = new FormData();
    data.set('poi', '{}');
    expect((await proxyPoiUpdate(new Request(URL_, { method: 'PUT', headers: { origin: 'http://evil.test' }, body: data }), '42')).status).toBe(403);
    cookiesMock.mockResolvedValue({ get: () => undefined });
    expect((await proxyPoiUpdate(new Request(URL_, { method: 'PUT', headers: { origin: 'http://localhost:3001' }, body: data }), '42')).status).toBe(401);
    expect(fetchBackendMock).not.toHaveBeenCalled();
  });

  it('rejects malformed multipart POI JSON and over-limit uploads', async () => {
    for (const poi of ['not-json', '[]']) {
      const data = new FormData();
      data.set('poi', poi);
      const response = await proxyPoiUpdate(new Request(URL_, { method: 'PUT', headers: { origin: 'http://localhost:3001' }, body: data }), '42');
      expect(response.status).toBe(400);
    }
    const oversized = new FormData();
    oversized.set('poi', '{}');
    oversized.append('photos', new File([new Uint8Array(4 * 1024 * 1024 + 1)], 'large.png', { type: 'image/png' }));
    expect((await proxyPoiUpdate(new Request(URL_, { method: 'PUT', headers: { origin: 'http://localhost:3001' }, body: oversized }), '42')).status).toBe(400);
    expect(fetchBackendMock).not.toHaveBeenCalled();
  });
  const body = { name: 'My Khe Beach', expectedUpdatedAtUtc: UPDATED_AT_VERBATIM, confirmDuplicate: true, referenceSnapshotToken: 'TOKEN' };

  it.each(['Staff', 'Administrator'] as const)('forwards the body unchanged for %s (7-digit string intact)', async (role) => {
    cookiesMock.mockResolvedValue(cookiesFor(role));
    fetchBackendMock.mockResolvedValue(upstream({ messageCode: 'MSG192', changedFields: [], poi: JSON.parse(ADMIN_POI_DETAIL_JSON) }, 200));
    const response = await proxyPoiUpdate(put(body), '42');
    expect(response.status).toBe(200);
    const [path, init] = fetchBackendMock.mock.calls[0];
    expect(path).toBe('/api/v1/admin/pois/42');
    expect(init.method).toBe('PUT');
    expect(JSON.parse(init.body)).toEqual(body);
    expect(init.body).toContain(UPDATED_AT_VERBATIM);
    expect((await response.json()).poi.updatedAtUtc).toBe(UPDATED_AT_VERBATIM);
  });

  it('rejects cross-origin and missing-origin writes before any backend call', async () => {
    expect((await proxyPoiUpdate(put(body, { origin: 'http://evil.test', 'content-type': 'application/json' }), '42')).status).toBe(403);
    expect((await proxyPoiUpdate(put(body, { 'content-type': 'application/json' }), '42')).status).toBe(403);
    expect(fetchBackendMock).not.toHaveBeenCalled();
  });

  it('rejects non-JSON content type (415) and malformed or non-object JSON (400)', async () => {
    expect((await proxyPoiUpdate(put(body, { origin: 'http://localhost:3001', 'content-type': 'text/plain' }), '42')).status).toBe(415);
    expect((await proxyPoiUpdate(put('{oops'), '42')).status).toBe(400);
    expect((await proxyPoiUpdate(put('[1]'), '42')).status).toBe(400);
    expect(fetchBackendMock).not.toHaveBeenCalled();
  });

  it('401 clears nothing extra without a session', async () => {
    cookiesMock.mockResolvedValue({ get: () => undefined });
    expect((await proxyPoiUpdate(put(body), '42')).status).toBe(401);
    expect(fetchBackendMock).not.toHaveBeenCalled();
  });

  it('keeps ProblemDetails metadata for 400 / 404 / 409 and drops unknown fields', async () => {
    const cases: [number, Record<string, unknown>][] = [
      [400, { errors: { Name: ['required'], 'OpeningHours[0].DayOfWeek': ['bad'] }, traceId: 'secret' }],
      [404, { errorCode: 'Poi.ReferenceNotFound' }],
      [409, { errorCode: 'Poi.PossibleDuplicate', existingPoiId: 7 }],
      [409, { errorCode: 'POI.ReferenceMismatch', messageCode: 'MSG194', activeItinerariesCount: 3, activeRoutesCount: 1, openCommercialBookingsCount: 2, referenceSnapshotToken: 'NEW', detail: 'internal' }],
      [409, { errorCode: 'Poi.CategoryChangeBlocked', hasProviderLink: true, commercialServiceCount: 2 }],
      [409, { errorCode: 'Poi.StaleVersion' }],
      [409, { errorCode: 'Poi.Inactive' }],
    ];
    for (const [status, payload] of cases) {
      fetchBackendMock.mockResolvedValueOnce(upstream(payload, status));
      const response = await proxyPoiUpdate(put(body), '42');
      expect(response.status).toBe(status);
      expect(response.headers.get('Cache-Control')).toBe('no-store');
      const out = await response.json();
      const { traceId, detail, ...kept } = payload;
      void traceId; void detail;
      expect(out).toEqual(kept);
    }
  });

  it('maps backend 403 to the access-required code, 5xx to POI.Unavailable', async () => {
    fetchBackendMock.mockResolvedValueOnce(upstream({ title: 'generic' }, 403));
    const forbidden = await proxyPoiUpdate(put(body), '42');
    expect(forbidden.status).toBe(403);
    expect((await forbidden.json()).errorCode).toBe('POI_MANAGEMENT_ACCESS_REQUIRED');
    fetchBackendMock.mockResolvedValueOnce(upstream({ title: 'boom' }, 503));
    const down = await proxyPoiUpdate(put(body), '42');
    expect(down.status).toBe(503);
    expect((await down.json()).errorCode).toBe('POI.Unavailable');
    fetchBackendMock.mockRejectedValueOnce(new Error('net'));
    expect((await proxyPoiUpdate(put(body), '42')).status).toBe(503);
  });
});
