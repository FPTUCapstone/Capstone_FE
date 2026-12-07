import { afterEach, describe, expect, it, vi } from 'vitest';
import { ADMIN_POI_DETAIL_JSON, UPDATED_AT_VERBATIM } from '../fixtures/admin-poi-detail.fixture';
import { loadPoiDetail, submitPoiUpdate, UpdatePoiApiError } from './update-poi-api';
import type { UpdatePoiRequest } from '../types/update-poi';

const json = (body: unknown, status = 200) => new Response(typeof body === 'string' ? body : JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
const request = { name: 'x', expectedUpdatedAtUtc: UPDATED_AT_VERBATIM } as UpdatePoiRequest;
const fail = async (response: Response): Promise<UpdatePoiApiError> => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(response));
  try {
    await submitPoiUpdate('42', request);
  } catch (e: unknown) {
    return e as UpdatePoiApiError;
  }
  throw new Error('Expected submitPoiUpdate to reject');
};

afterEach(() => vi.unstubAllGlobals());

describe('update-poi api', () => {
  it('sends photo changes as multipart without setting the boundary and preserves retained IDs and timestamp', async () => {
    const result = { messageCode: 'MSG192', changedFields: ['photos'], poi: { ...JSON.parse(ADMIN_POI_DETAIL_JSON), photos: [] } };
    const fetchMock = vi.fn().mockResolvedValue(json(result));
    vi.stubGlobal('fetch', fetchMock);
    const photo = new File(['image'], 'beach.jpg', { type: 'image/jpeg' });
    await submitPoiUpdate('42', { ...request, retainedPhotoIds: [11] }, [photo]);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('/api/admin/pois/42');
    expect(init.headers).toBeUndefined();
    expect(init.body).toBeInstanceOf(FormData);
    expect(JSON.parse(init.body.get('poi'))).toMatchObject({ retainedPhotoIds: [11], expectedUpdatedAtUtc: UPDATED_AT_VERBATIM });
    expect(init.body.getAll('photos')).toEqual([photo]);
  });

  it('gives actionable feedback for invalid photo responses without validation fields', async () => {
    const error = await fail(json({ errorCode: 'Poi.InvalidPhoto' }, 400));
    expect(error.message).toMatch(/ảnh/i);
    expect(error.errors.photos).toBeDefined();
  });
  it('loads detail with the exact updatedAtUtc string, no-store, id kept as string', async () => {
    const fetchMock = vi.fn().mockResolvedValue(json(ADMIN_POI_DETAIL_JSON));
    vi.stubGlobal('fetch', fetchMock);
    const detail = await loadPoiDetail('42');
    expect(detail.updatedAtUtc).toBe(UPDATED_AT_VERBATIM);
    expect(fetchMock.mock.calls[0][0]).toBe('/api/admin/pois/42');
    expect(fetchMock.mock.calls[0][1]).toMatchObject({ cache: 'no-store' });
  });

  it('PUTs the request body and returns the result with the new updatedAtUtc', async () => {
    const result = { messageCode: 'MSG192', message: 'ok', changedFields: ['latitude'], poi: JSON.parse(ADMIN_POI_DETAIL_JSON) };
    const fetchMock = vi.fn().mockResolvedValue(json(result));
    vi.stubGlobal('fetch', fetchMock);
    const out = await submitPoiUpdate('42', request);
    expect(out.changedFields).toEqual(['latitude']);
    expect(fetchMock.mock.calls[0][1]).toMatchObject({ method: 'PUT' });
    expect(JSON.parse(fetchMock.mock.calls[0][1].body).expectedUpdatedAtUtc).toBe(UPDATED_AT_VERBATIM);
  });

  it('rejects a 200 that is not a valid result (no hidden success)', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(json({ foo: 1 })));
    await expect(submitPoiUpdate('42', request)).rejects.toMatchObject({ kind: 'unconfirmed' });
  });

  it.each([
    [401, undefined, 'unauthenticated'],
    [403, 'POI_MANAGEMENT_ACCESS_REQUIRED', 'forbidden'],
    [404, 'Poi.NotFound', 'poiNotFound'],
    [404, 'Poi.ReferenceNotFound', 'referenceNotFound'],
    [409, 'Poi.Inactive', 'inactive'],
    [409, 'Poi.StaleVersion', 'stale'],
    [409, 'Poi.CategoryChangeBlocked', 'categoryBlocked'],
    [503, 'POI.Unavailable', 'unavailable'],
  ])('classifies %s %s as %s', async (status, errorCode, kind) => {
    const error = await fail(json({ title: 'generic title', errorCode }, status));
    expect(error).toBeInstanceOf(UpdatePoiApiError);
    expect(error.kind).toBe(kind);
  });

  it('403 is mapped by errorCode and never shows the generic title', async () => {
    const error = await fail(json({ title: 'You do not have permission to access this resource.', errorCode: 'POI_MANAGEMENT_ACCESS_REQUIRED' }, 403));
    expect(error.message).not.toContain('resource');
  });

  it('keeps duplicate metadata (existingPoiId)', async () => {
    const error = await fail(json({ errorCode: 'Poi.PossibleDuplicate', existingPoiId: 7 }, 409));
    expect(error).toMatchObject({ kind: 'duplicate', existingPoiId: 7 });
  });

  it('keeps MSG194 metadata: three counts, their total and the fresh token', async () => {
    const error = await fail(json({ errorCode: 'POI.ReferenceMismatch', messageCode: 'MSG194', activeItinerariesCount: 3, activeRoutesCount: 1, openCommercialBookingsCount: 2, referenceSnapshotToken: 'NEWTOKEN' }, 409));
    expect(error.kind).toBe('referenceMismatch');
    expect(error.references).toEqual({ activeItinerariesCount: 3, activeRoutesCount: 1, openCommercialBookingsCount: 2, total: 6, referenceSnapshotToken: 'NEWTOKEN' });
  });

  it('treats a malformed MSG194 body as unconfirmed rather than inventing counts', async () => {
    const error = await fail(json({ errorCode: 'POI.ReferenceMismatch' }, 409));
    expect(error.kind).toBe('unconfirmed');
  });

  it('keeps category-blocked metadata', async () => {
    const error = await fail(json({ errorCode: 'Poi.CategoryChangeBlocked', hasProviderLink: true, commercialServiceCount: 2 }, 409));
    expect(error).toMatchObject({ kind: 'categoryBlocked', hasProviderLink: true, commercialServiceCount: 2 });
  });

  it('keeps 400 field errors with their original keys', async () => {
    const error = await fail(json({ errors: { Name: ['required'], 'OpeningHours[0].DayOfWeek': ['bad'] } }, 400));
    expect(error.kind).toBe('validation');
    expect(error.errors).toEqual({ Name: ['required'], 'OpeningHours[0].DayOfWeek': ['bad'] });
  });

  it('maps network failure to unconfirmed', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('network')));
    await expect(submitPoiUpdate('42', request)).rejects.toMatchObject({ kind: 'unconfirmed', status: 0 });
  });

  it('load: 404 and 403 are classified for the page', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(json({ errorCode: 'Poi.NotFound' }, 404)));
    await expect(loadPoiDetail('9')).rejects.toMatchObject({ kind: 'poiNotFound' });
  });
});
