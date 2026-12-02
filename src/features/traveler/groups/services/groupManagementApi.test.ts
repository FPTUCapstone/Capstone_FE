import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/features/auth/session/authSession', () => ({
  AuthStorage: {
    getContext: () => ({ userId: 42, role: 'Traveler', status: 'Active', accessToken: 'test-access' }),
  },
}));

import type { Thread } from '../components/useMessenger';
import { removeMessengerGroupMember } from './groupManagementApi';

/** Audit 2026-12-02 #16: UC-20 Remove Group Member had no Web test. */
const travelGroup = { kind: 'group', id: 7, isClosed: false, group: { status: 'Active' } } as unknown as Thread;
const request = vi.fn();

beforeEach(() => {
  request.mockReset();
  vi.stubGlobal('fetch', request);
});
afterEach(() => vi.unstubAllGlobals());

function respond(status: number, body: unknown = null) {
  request.mockResolvedValueOnce(new Response(body === null ? null : JSON.stringify(body), { status }));
}

describe('removeMessengerGroupMember (UC-20)', () => {
  it('sends an authenticated, idempotent DELETE for the chosen member', async () => {
    respond(204);

    await removeMessengerGroupMember(travelGroup, 9);

    const [url, init] = request.mock.calls[0];
    expect(url).toMatch(/\/travel-groups\/7\/members\/9$/);
    expect(init).toMatchObject({ method: 'DELETE', headers: expect.objectContaining({ Authorization: 'Bearer test-access' }) });
    expect(init.headers['Idempotency-Key']).toMatch(/^[0-9a-f-]{36}$/);
  });

  it('retries a lost removal with the same Idempotency-Key, then forgets it after success', async () => {
    request.mockRejectedValueOnce(new TypeError('network down'));
    respond(204);
    respond(204);

    await expect(removeMessengerGroupMember(travelGroup, 10)).rejects.toBeDefined();
    await removeMessengerGroupMember(travelGroup, 10);
    await removeMessengerGroupMember(travelGroup, 10);

    const keys = request.mock.calls.map(([, init]) => init.headers['Idempotency-Key']);
    expect(keys[1]).toBe(keys[0]);
    expect(keys[2]).not.toBe(keys[1]);
  });

  it('refuses to remove the signed-in leader without calling the API', async () => {
    await expect(removeMessengerGroupMember(travelGroup, 42)).rejects.toMatchObject({
      status: 400,
      message: 'Chọn một thành viên khác để xóa khỏi nhóm.',
    });
    expect(request).not.toHaveBeenCalled();
  });

  it('explains in Vietnamese that only an active leader may remove members', async () => {
    respond(403, { title: 'Forbidden', errorCode: 'travel_group.forbidden' });

    await expect(removeMessengerGroupMember(travelGroup, 11)).rejects.toMatchObject({
      status: 403,
      message: 'Chỉ trưởng nhóm đang hoạt động mới được thực hiện thao tác này.',
    });
  });

  it('refuses a dissolved group without calling the API', async () => {
    const closed = { ...travelGroup, isClosed: true } as Thread;

    await expect(removeMessengerGroupMember(closed, 9)).rejects.toMatchObject({ status: 409 });
    expect(request).not.toHaveBeenCalled();
  });
});
