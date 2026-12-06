import { render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));

const mocks = vi.hoisted(() => ({
  getCookie: vi.fn(),
  redirect: vi.fn(),
  createPoiPage: vi.fn(() => <div data-testid="create-poi-page" />),
}));

vi.mock('next/headers', () => ({
  cookies: async () => ({ get: mocks.getCookie }),
}));
vi.mock('next/navigation', () => ({
  redirect: mocks.redirect,
  usePathname: () => '/admin/catalogue/points-of-interest/new',
  useRouter: () => ({ replace: vi.fn(), refresh: vi.fn() }),
}));
vi.mock('@/features/admin/create-poi', () => ({
  CreatePoiPage: mocks.createPoiPage,
}));

import NewPoiPage from './page';
import {
  ADMIN_ACCESS_TOKEN_COOKIE,
  ADMIN_SESSION_SEAL_COOKIE,
  ADMIN_SESSION_SECRET_ENV,
  createAdminSessionSeal,
} from '@/lib/server/adminSession';

const TEST_SECRET = Buffer.from('0123456789abcdef0123456789abcdef', 'utf8').toString('base64url');

function mockSealedSession(role: 'Administrator' | 'Staff', options?: { mustChangePassword?: boolean }) {
  const sealed = createAdminSessionSeal({
    token: 'valid-token',
    role,
    userId: role === 'Administrator' ? 1 : 2,
    mustChangePassword: options?.mustChangePassword,
    expiresAt: new Date(Date.now() + 10 * 60 * 1000),
    secret: TEST_SECRET,
  })!;
  mocks.getCookie.mockImplementation((name: string) => {
    if (name === ADMIN_ACCESS_TOKEN_COOKIE) return { value: 'valid-token' };
    if (name === ADMIN_SESSION_SEAL_COOKIE) return { value: sealed.seal };
    return undefined;
  });
}

describe('NewPoiPage (/admin/catalogue/points-of-interest/new)', () => {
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

  it('redirects a mustChangePassword session to /admin/first-password without rendering CreatePoiPage (P2-TM228-2)', async () => {
    mockSealedSession('Staff', { mustChangePassword: true });

    const element = await NewPoiPage();
    render(element);

    expect(mocks.redirect).toHaveBeenCalledWith('/admin/first-password');
    expect(mocks.createPoiPage).not.toHaveBeenCalled();
  });

  it('renders CreatePoiPage for a Staff session without mustChangePassword', async () => {
    mockSealedSession('Staff');

    const element = await NewPoiPage();
    render(element);

    expect(mocks.redirect).not.toHaveBeenCalled();
    expect(screen.getByTestId('create-poi-page')).toBeTruthy();
  });
});
