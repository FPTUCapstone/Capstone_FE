import { render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));

const mocks = vi.hoisted(() => ({
  getCookie: vi.fn(),
  redirect: vi.fn(),
  verifyAdminSessionFromCookies: vi.fn(),
  updatePoiPage: vi.fn((props: { poiId: string; role: string }) => (
    <div data-testid="update-poi-page" data-poi-id={props.poiId} data-role={props.role} />
  )),
}));

vi.mock('next/headers', () => ({
  cookies: async () => ({ get: mocks.getCookie }),
}));
vi.mock('next/navigation', () => ({
  redirect: mocks.redirect,
  usePathname: () => '/admin/catalogue/points-of-interest/42/edit',
  useRouter: () => ({ replace: vi.fn(), refresh: vi.fn() }),
}));
vi.mock('@/lib/server/adminSession', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/server/adminSession')>();
  return {
    ...actual,
    verifyAdminSessionFromCookies: mocks.verifyAdminSessionFromCookies,
  };
});
vi.mock('@/features/admin/update-poi', () => ({
  UpdatePoiPage: mocks.updatePoiPage,
}));

import EditPoiPage from './page';
import {
  ADMIN_ACCESS_TOKEN_COOKIE,
  ADMIN_SESSION_SEAL_COOKIE,
  ADMIN_SESSION_SECRET_ENV,
  createAdminSessionSeal,
} from '@/lib/server/adminSession';

const TEST_SECRET = Buffer.from('0123456789abcdef0123456789abcdef', 'utf8').toString('base64url');

function mockSealedSession(role: 'Administrator' | 'Staff', token = 'valid-token') {
  const sealed = createAdminSessionSeal({
    token,
    role,
    userId: role === 'Administrator' ? 1 : 2,
    expiresAt: new Date(Date.now() + 10 * 60 * 1000),
    secret: TEST_SECRET,
  })!;
  mocks.getCookie.mockImplementation((name: string) => {
    if (name === ADMIN_ACCESS_TOKEN_COOKIE) return { value: token };
    if (name === ADMIN_SESSION_SEAL_COOKIE) return { value: sealed.seal };
    return undefined;
  });
}

describe('EditPoiPage (/admin/catalogue/points-of-interest/[id]/edit, Screen #18)', () => {
  let priorSecret: string | undefined;

  beforeEach(async () => {
    vi.clearAllMocks();
    priorSecret = process.env[ADMIN_SESSION_SECRET_ENV];
    process.env[ADMIN_SESSION_SECRET_ENV] = TEST_SECRET;
    const actual = await vi.importActual<typeof import('@/lib/server/adminSession')>('@/lib/server/adminSession');
    mocks.verifyAdminSessionFromCookies.mockImplementation(actual.verifyAdminSessionFromCookies);
  });

  afterEach(() => {
    if (priorSecret === undefined) delete process.env[ADMIN_SESSION_SECRET_ENV];
    else process.env[ADMIN_SESSION_SECRET_ENV] = priorSecret;
  });

  it('redirects missing or unsealed session to admin login with returnUrl', async () => {
    mocks.getCookie.mockReturnValue(undefined);
    await EditPoiPage({ params: Promise.resolve({ id: '42' }) });
    expect(mocks.redirect).toHaveBeenCalledWith(
      '/admin/login?returnUrl=%2Fadmin%2Fcatalogue%2Fpoints-of-interest%2F42%2Fedit',
    );
    expect(mocks.updatePoiPage).not.toHaveBeenCalled();
  });

  it('redirects a mustChangePassword session to /admin/first-password without rendering UpdatePoiPage (P2-TM228-2)', async () => {
    mockSealedSession('Administrator');
    mocks.verifyAdminSessionFromCookies.mockReturnValueOnce({
      role: 'Administrator',
      mustChangePassword: true,
    } as never);

    const element = await EditPoiPage({ params: Promise.resolve({ id: '42' }) });
    render(element);

    expect(mocks.redirect).toHaveBeenCalledWith('/admin/first-password');
    expect(mocks.updatePoiPage).not.toHaveBeenCalled();
  });

  it.each(['Staff', 'Administrator'] as const)(
    'allows %s and passes the exact string POI id into UpdatePoiPage',
    async (role) => {
      mockSealedSession(role);
      const element = await EditPoiPage({ params: Promise.resolve({ id: '9007199254740993' }) });
      render(element);

      expect(mocks.redirect).not.toHaveBeenCalled();
      const page = screen.getByTestId('update-poi-page');
      expect(page.getAttribute('data-poi-id')).toBe('9007199254740993');
      expect(page.getAttribute('data-role')).toBe(role);
    },
  );

  it.each(['Traveler', 'TourOperator'] as const)(
    'blocks %s role with AccessDenied and does not render UpdatePoiPage',
    async (blockedRole) => {
      mocks.verifyAdminSessionFromCookies.mockReturnValueOnce({
        role: blockedRole as never,
        token: 'other-token',
      });
      const element = await EditPoiPage({ params: Promise.resolve({ id: '42' }) });
      render(element);

      expect(mocks.redirect).not.toHaveBeenCalled();
      expect(screen.queryByTestId('update-poi-page')).toBeNull();
      expect(screen.getByRole('heading', { level: 1 }).textContent).toBeTruthy();
      expect(screen.getByRole('link', { name: /đăng nhập quản trị/i }).getAttribute('href')).toBe('/admin/login');
    },
  );
});
