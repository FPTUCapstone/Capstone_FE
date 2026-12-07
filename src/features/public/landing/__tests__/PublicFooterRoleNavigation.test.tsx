import React from 'react';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthStorage, type WebAuthContext } from '@/features/auth/session/authSession';
import { ROUTES } from '@/lib/routes';
import { PublicFooter } from '../components/PublicFooter';
import { PartnerEcosystemSection } from '../components/PartnerEcosystemSection';

const routerMocks = vi.hoisted(() => ({
  push: vi.fn(),
  refresh: vi.fn(),
}));

const apiMocks = vi.hoisted(() => ({
  webLogout: vi.fn(),
}));

vi.mock('next/navigation', () => ({
  useRouter: () => ({
    push: routerMocks.push,
    refresh: routerMocks.refresh,
  }),
}));

vi.mock('@/lib/authApi', () => ({
  webLogout: apiMocks.webLogout,
}));

function makeContext(overrides: Partial<Record<string, unknown>> = {}): WebAuthContext {
  return AuthStorage.accept(
    {
      userId: 10,
      email: 'user@tripmate.vn',
      fullName: 'Test User',
      role: 'Traveler',
      status: 'Active',
      applicationStatus: null,
      applicationUnresolved: false,
      accessToken: 'token-123',
      accessTokenExpiresAtUtc: new Date(Date.now() + 60_000).toISOString(),
      ...overrides,
    },
    false,
  );
}

describe('Role-aware PublicFooter & PartnerEcosystemSection', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    AuthStorage.clear();
    apiMocks.webLogout.mockResolvedValue(undefined);
  });

  afterEach(() => {
    cleanup();
    AuthStorage.clear();
  });

  it('links guests to the Android download section', () => {
    render(<PublicFooter />);
    expect(screen.getByRole('link', { name: 'TripMate cho Android' }).getAttribute('href')).toBe('/#android-download');
  });

  it('opens an interactive Become Partner dialog for authenticated Traveler instead of dead redirect loop', async () => {
    makeContext({ role: 'Traveler' });
    render(<PublicFooter />);

    const becomePartnerBtn = screen.getByRole('button', { name: /Trở thành đối tác/i });
    fireEvent.click(becomePartnerBtn);

    const dialog = screen.getByRole('dialog');
    expect(dialog).toBeDefined();
    expect(screen.getByText(/Yêu cầu tài khoản doanh nghiệp riêng/i)).toBeDefined();

    // Unrelated guest links are hidden for authenticated Traveler
    expect(screen.queryByRole('link', { name: /Đăng nhập đối tác/i })).toBeNull();
    expect(screen.queryByRole('link', { name: /Cổng quản trị viên/i })).toBeNull();

    // Clicking "Đăng xuất & Đăng ký đối tác" logs out and navigates to /partner/register
    fireEvent.click(screen.getByRole('button', { name: /Đăng xuất & Đăng ký đối tác/i }));
    await waitFor(() => {
      expect(apiMocks.webLogout).toHaveBeenCalledOnce();
      expect(AuthStorage.getContext()).toBeNull();
      expect(routerMocks.push).toHaveBeenCalledWith(ROUTES.partner.register);
    });
  });

  it('hides /plan and partner registration for AwaitingSignature TourOperator and routes to contract signing', () => {
    makeContext({
      role: 'TourOperator',
      applicationStatus: 'Approved',
      onboardingState: 'AwaitingSignature',
    });
    render(<PublicFooter />);

    expect(screen.queryByRole('link', { name: /Lập lịch trình thông minh/i })).toBeNull();
    expect(screen.queryByRole('link', { name: /Trở thành đối tác/i })).toBeNull();
    expect(screen.queryByRole('button', { name: /Trở thành đối tác/i })).toBeNull();

    const contractLinks = screen.getAllByRole('link', { name: /Ký hợp đồng đối tác/i });
    expect(contractLinks.length).toBeGreaterThanOrEqual(1);
    expect(contractLinks[0].getAttribute('href')).toBe(ROUTES.partner.contract);
  });

  it.each([
    ['Administrator', ROUTES.admin.dashboard, /Vào Cổng quản trị/i],
    ['Staff', ROUTES.admin.staffDashboard, /Vào Cổng nhân viên/i],
    ['ServiceProvider', ROUTES.provider.bookings, /Vào Cổng đối tác dịch vụ/i],
  ] as const)('adapts footer and hides /plan + partner onboarding for %s', (role, href, labelPattern) => {
    makeContext({ role });
    render(<PublicFooter />);

    expect(screen.queryByRole('link', { name: /Lập lịch trình thông minh/i })).toBeNull();
    expect(screen.queryByRole('link', { name: /Trở thành đối tác/i })).toBeNull();
    expect(screen.queryByRole('link', { name: /Đăng nhập du khách/i })).toBeNull();
    const portalLinks = screen.getAllByRole('link', { name: labelPattern });
    expect(portalLinks[0].getAttribute('href')).toBe(href);
  });

  it('opens Become Partner dialog in PartnerEcosystemSection for authenticated Traveler and routes management roles to workspace', () => {
    makeContext({ role: 'Traveler' });
    const { unmount } = render(<PartnerEcosystemSection />);
    fireEvent.click(screen.getByRole('button', { name: /Đăng ký trở thành đơn vị tổ chức tour/i }));
    expect(screen.getByRole('dialog')).toBeDefined();
    expect(screen.queryByRole('link', { name: /Tra cứu Hồ sơ Đăng ký/i })).toBeNull();
    unmount();

    makeContext({ role: 'Staff' });
    render(<PartnerEcosystemSection />);
    expect(screen.queryByRole('link', { name: /Đăng ký trở thành đơn vị tổ chức tour/i })).toBeNull();
    expect(screen.getByRole('link', { name: /Vào Cổng nhân viên/i }).getAttribute('href')).toBe(
      ROUTES.admin.staffDashboard,
    );
  });
});
