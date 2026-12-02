import { afterEach, describe, expect, it, vi } from 'vitest';
import { activateRoute, createRoute, deactivateRoute, loadRoute, loadRouteOptions, RouteApiError, routeMessages, updateRoute, validateRoute } from './route-api';

const input = { fromPoiId: 1, toPoiId: 2, distanceKm: 2.5, estimatedDurationMinutes: 10, transportMode: 'Walking' as const, routeNote: null };
const route = { ...input, id: 9, fromPoiName: 'Origin', toPoiName: 'Destination', status: 'Active', createdAtUtc: '2026-11-13T00:00:00Z', messageCode: 'MSG139' };
afterEach(() => vi.unstubAllGlobals());
describe('UC-54 route contract', () => {
  it.each([
    ['Routes.DuplicateSubmission', 'This route creation has already been submitted. Check Routes List before retrying.'],
    ['Routes.DuplicateRoute', 'A route with these endpoints and transport mode already exists.'],
  ])('preserves an allowlisted conflict explanation for %s', async (errorCode, message) => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json({ errorCode, title: 'Untrusted upstream detail' }, { status: 409 })));
    await expect(createRoute(input, 'key')).rejects.toMatchObject({ status: 409, message, errorCode });
  });
  it('sends canonical fields and the operation identifier', async () => {
    const fetcher = vi.fn().mockResolvedValue(Response.json(route, { status: 201 }));
    vi.stubGlobal('fetch', fetcher);
    expect((await createRoute(input, 'operation-key')).id).toBe(9);
    expect(fetcher.mock.calls[0][1].headers['Idempotency-Key']).toBe('operation-key');
    expect(JSON.parse(fetcher.mock.calls[0][1].body)).toEqual(input);
  });
  it.each([{}, { ...route, status: 'Inactive' }, { ...route, messageCode: 'MSG129' }])('never reports malformed success as creation', async body => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json(body, { status: 201 })));
    await expect(createRoute(input, 'key')).rejects.toBeInstanceOf(RouteApiError);
  });
  it('maps approved endpoint validation error and field details', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json({ errorCode: 'MSG141', title: 'Select two different Active points of interest.', errors: { ToPoiId: ['Select two different Active points of interest.'] } }, { status: 400 })));
    await expect(createRoute(input, 'key')).rejects.toMatchObject({ message: 'Select two different Active points of interest.', errorCode: 'MSG141' });
  });
  it('rejects arbitrary modes from the options service', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json({ pois: [], transportModes: ['Plane'] })));
    await expect(loadRouteOptions()).rejects.toBeInstanceOf(RouteApiError);
  });
  it('validates distinct endpoints, positivity, storage precision and optional note', () => {
    expect(validateRoute(input)).toEqual({});
    expect(validateRoute({ ...input, fromPoiId: null, toPoiId: null })).toMatchObject({ fromPoiId: 'This field is required.', toPoiId: 'This field is required.' });
    expect(validateRoute({ ...input, toPoiId: 1 })).toHaveProperty('toPoiId');
    for (const value of [0, -1, NaN, Infinity]) expect(validateRoute({ ...input, distanceKm: value })).toHaveProperty('distanceKm');
    for (const value of [0, -1, 1.2, 14401]) expect(validateRoute({ ...input, estimatedDurationMinutes: value })).toHaveProperty('estimatedDurationMinutes');
    expect(validateRoute({ ...input, distanceKm: 1.234 })).toHaveProperty('distanceKm');
    expect(validateRoute({ ...input, routeNote: 'a'.repeat(2001) })).toHaveProperty('routeNote');
  });
});

describe('UC-55 update route contract', () => {
  const detail = { ...route, status: 'Active', messageCode: undefined, concurrencyToken: 'A'.repeat(64), requiresReview: false, reviewFlaggedAtUtc: null, reviewFlagReason: null };
  const updated = { ...detail, messageCode: 'MSG140', message: 'Route updated successfully.', changedFields: ['distanceKm'] };
  const updateInput = { ...input, concurrencyToken: 'A'.repeat(64) };

  it('loads a route with its concurrency token from the admin proxy', async () => {
    const fetcher = vi.fn().mockResolvedValue(Response.json(detail));
    vi.stubGlobal('fetch', fetcher);
    const loaded = await loadRoute(9);
    expect(fetcher.mock.calls[0][0]).toBe('/api/admin/routes/9');
    expect(loaded.concurrencyToken).toBe('A'.repeat(64));
  });
  it('never accepts a loaded route without a concurrency token', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json({ ...detail, concurrencyToken: undefined })));
    await expect(loadRoute(9)).rejects.toMatchObject({ status: 502, message: routeMessages.MSG127 });
  });
  it('sends PUT with the canonical fields and the token, and accepts only MSG140', async () => {
    const fetcher = vi.fn().mockResolvedValue(Response.json(updated));
    vi.stubGlobal('fetch', fetcher);
    expect((await updateRoute(9, updateInput)).changedFields).toEqual(['distanceKm']);
    expect(fetcher.mock.calls[0][0]).toBe('/api/admin/routes/9');
    expect(fetcher.mock.calls[0][1].method).toBe('PUT');
    expect(JSON.parse(fetcher.mock.calls[0][1].body)).toEqual(updateInput);
    expect(fetcher.mock.calls[0][1].headers['Idempotency-Key']).toBeUndefined();
  });
  it.each([{ ...updated, messageCode: 'MSG139' }, { ...updated, concurrencyToken: undefined }, {}])('never reports a malformed success as an update', async body => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json(body)));
    await expect(updateRoute(9, updateInput)).rejects.toBeInstanceOf(RouteApiError);
  });
  it.each([
    [409, 'Routes.StaleVersion', 'This route was changed by someone else. Reload it and try again.'],
    [409, 'Routes.AlreadyActive', 'This route is already Active. Reload it to see the current state.'],
    [409, 'Routes.AlreadyInactive', 'This route is already Inactive. Reload it to see the current state.'],
    [409, 'Routes.DuplicateRoute', 'A route with these endpoints and transport mode already exists.'],
    [404, 'Routes.NotFound', 'The route was not found.'],
  ])('maps %s %s to its own message instead of MSG127', async (status, errorCode, message) => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json({ errorCode, title: 'Untrusted upstream detail' }, { status })));
    await expect(updateRoute(9, updateInput)).rejects.toMatchObject({ status, message, errorCode });
  });
  it('keeps the offered deactivation of MSG141 responses', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json({ errorCode: 'MSG141', canDeactivate: true }, { status: 400 })));
    await expect(updateRoute(9, updateInput)).rejects.toMatchObject({ errorCode: 'MSG141', message: routeMessages.MSG141, canDeactivate: true });
  });
  it('maps a network failure to MSG127', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('offline')));
    await expect(updateRoute(9, updateInput)).rejects.toMatchObject({ status: 0, message: routeMessages.MSG127 });
  });
  it.each([
    ['deactivate', deactivateRoute, 'Inactive'],
    ['activate', activateRoute, 'Active'],
  ] as const)('%s POSTs the token and requires the new status with MSG140', async (action, call, status) => {
    const fetcher = vi.fn().mockResolvedValue(Response.json({ ...updated, status, changedFields: ['status'] }));
    vi.stubGlobal('fetch', fetcher);
    expect((await call(9, 'T'.repeat(64))).status).toBe(status);
    expect(fetcher.mock.calls[0][0]).toBe(`/api/admin/routes/9/${action}`);
    expect(fetcher.mock.calls[0][1].method).toBe('POST');
    expect(JSON.parse(fetcher.mock.calls[0][1].body)).toEqual({ concurrencyToken: 'T'.repeat(64) });
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json({ ...updated, status: status === 'Active' ? 'Inactive' : 'Active' })));
    await expect(call(9, 'T'.repeat(64))).rejects.toBeInstanceOf(RouteApiError);
  });
});
