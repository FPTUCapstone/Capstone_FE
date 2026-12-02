import { render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));

const mocks = vi.hoisted(() => ({
  getCookie: vi.fn(),
  redirect: vi.fn(),
  notFound: vi.fn(() => { throw new Error('NEXT_NOT_FOUND'); }),
}));

vi.mock('next/headers', () => ({
  cookies: async () => ({ get: mocks.getCookie }),
}));

vi.mock('next/navigation', () => ({
  redirect: mocks.redirect,
  notFound: mocks.notFound,
}));

import { AdminAccessDeniedView } from '@/features/admin/staff/components/AdminAccessDeniedView';
import {
  ADMIN_ACCESS_TOKEN_COOKIE,
  ADMIN_SESSION_SEAL_COOKIE,
  ADMIN_SESSION_SECRET_ENV,
  createAdminSessionSeal,
} from '@/lib/server/adminSession';
vi.mock('@/features/admin/routes/components/UpdateRouteView', () => ({ UpdateRouteView: ({ routeId }: { routeId: number }) => <h1>Update Route {routeId}</h1> }));
import UpdateRoutePage from './page';

const TEST_SECRET = Buffer.from('0123456789abcdef0123456789abcdef', 'utf8').toString('base64url');
const params = (id: string) => ({ params: Promise.resolve({ id }) });

function mockSealedSession(role: 'Administrator' | 'Staff' = 'Staff', token = 'valid-token') {
  const sealed = createAdminSessionSeal({
    token,
    role,
    userId: 1,
    expiresAt: new Date(Date.now() + 10 * 60 * 1000),
    secret: TEST_SECRET,
  })!;
  mocks.getCookie.mockImplementation((name: string) => {
    if (name === ADMIN_ACCESS_TOKEN_COOKIE) return { value: token };
    if (name === ADMIN_SESSION_SEAL_COOKIE) return { value: sealed.seal };
    return undefined;
  });
}

describe('UpdateRoutePage (/admin/routes/[id]/edit)', () => {
  let priorSecret: string | undefined;

  beforeEach(() => {
    vi.clearAllMocks();
    priorSecret = process.env[ADMIN_SESSION_SECRET_ENV];
    process.env[ADMIN_SESSION_SECRET_ENV] = TEST_SECRET;
  });

  afterEach(() => {
    if (priorSecret === undefined) delete process.env[ADMIN_SESSION_SECRET_ENV];
    else process.env[ADMIN_SESSION_SECRET_ENV] = priorSecret;
  });

  it('redirects a missing session to admin login with the edit page as returnUrl', async () => {
    mocks.getCookie.mockReturnValue(undefined);

    await UpdateRoutePage(params('9'));

    expect(mocks.redirect).toHaveBeenCalledWith('/admin/login?returnUrl=%2Fadmin%2Froutes%2F9%2Fedit');
  });

  it('renders the Update Route screen for authenticated Staff with the numeric route id', async () => {
    mockSealedSession('Staff');

    render(await UpdateRoutePage(params('9')));

    expect(screen.getByRole('heading', { level: 1, name: 'Update Route 9' })).toBeTruthy();
  });

  it('renders AdminAccessDeniedView for authenticated Administrator (BR-115)', async () => {
    mockSealedSession('Administrator');

    const view = await UpdateRoutePage(params('9'));

    expect(mocks.redirect).not.toHaveBeenCalled();
    expect(view?.type).toBe(AdminAccessDeniedView);
  });

  it.each(['abc', '0', '-3', '1.5', '9x', '', '9007199254740993'])('responds not-found for the invalid route id %j', async id => {
    mockSealedSession('Staff');

    await expect(UpdateRoutePage(params(id))).rejects.toThrow('NEXT_NOT_FOUND');
    expect(mocks.notFound).toHaveBeenCalled();
  });
});
