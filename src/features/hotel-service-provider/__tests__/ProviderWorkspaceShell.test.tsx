import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { ProviderWorkspaceShell } from '../components/ProviderWorkspaceShell';
import { ServiceBookingRequestsView } from '../components/w103/ServiceBookingRequestsView';
import { ProviderBookingService } from '../services/providerBookingService';
import { formatRemainingSla } from '../utils/formatters';
import { testBooking } from './testBooking';

const navMock = vi.hoisted(() => ({
  pathname: '/provider/bookings',
  replace: vi.fn(),
  refresh: vi.fn(),
}));

vi.mock('next/navigation', () => ({
  usePathname: () => navMock.pathname,
  useRouter: () => ({ replace: navMock.replace, refresh: navMock.refresh }),
  useSearchParams: () => new URLSearchParams(),
}));

vi.mock('../services/providerBookingService', () => ({
  ProviderBookingService: { fetchBookingRequests: vi.fn() },
}));

vi.mock('@/features/notifications/WorkspaceNotificationBell', () => ({
  WebSessionNotificationBell: ({ role }: { role: string }) => (
    <button type="button" aria-label={`Notifications for ${role}`}>
      Bell
    </button>
  ),
}));

vi.mock('@/lib/authApi', () => ({
  webLogout: vi.fn().mockResolvedValue(undefined),
}));

describe('ProviderWorkspaceShell & unified locale consistency', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.localStorage.clear();
    navMock.pathname = '/provider/bookings';
    vi.mocked(ProviderBookingService.fetchBookingRequests).mockResolvedValue({
      items: [testBooking],
      totalCount: 1,
      page: 1,
      pageSize: 20,
    });
  });

  it('renders authenticated user identity, all 3 nav links, notification bell, and switches VI/EN cleanly', async () => {
    render(
      <ProviderWorkspaceShell userName="Nguyen Van Minh" userEmail="minh@hoianhotel.vn">
        <ServiceBookingRequestsView />
      </ProviderWorkspaceShell>
    );

    await screen.findAllByText('SR-9');

    // Displays real authenticated user info, not hardcoded mocks
    expect(screen.getAllByText('Nguyen Van Minh').length).toBeGreaterThan(0);
    expect(screen.getByText('minh@hoianhotel.vn')).toBeDefined();
    expect(screen.queryByText('Trần Thị Lan')).toBeNull();

    // All 3 workspace routes and real notification bell present
    expect(screen.getByRole('link', { name: /Yêu cầu đặt dịch vụ/i })).toBeDefined();
    expect(screen.getByRole('link', { name: /Lịch dịch vụ/i })).toBeDefined();
    // Commission statements (UC-82 / #105) are hidden unless the feature flag is on.
    expect(screen.queryByRole('link', { name: /Bảng kê hoa hồng/i })).toBeNull();
    expect(screen.getByRole('button', { name: 'Notifications for ServiceProvider' })).toBeDefined();

    // Default inside workspace shell is 100% Vietnamese (headings + StatusBadge + nav)
    expect(screen.getByRole('heading', { name: 'Yêu cầu đặt dịch vụ' })).toBeDefined();
    expect(screen.getAllByText('Chờ xác nhận').length).toBeGreaterThan(0);
    expect(screen.queryByText('Pending Confirmation')).toBeNull();

    // Switching to EN switches navigation, page copy, and StatusBadge together
    fireEvent.click(screen.getByRole('button', { name: 'EN' }));

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Service Booking Requests' })).toBeDefined();
      expect(screen.getByRole('link', { name: /Service Availability/i })).toBeDefined();
      expect(screen.getAllByText('Pending Confirmation').length).toBeGreaterThan(0);
      expect(screen.queryByText('Chờ xác nhận')).toBeNull();
    });
  });

  it('shows the commission statements link only when the feature flag is enabled', async () => {
    vi.stubEnv('NEXT_PUBLIC_PROVIDER_COMMISSION_STATEMENTS_ENABLED', 'true');
    try {
      render(
        <ProviderWorkspaceShell>
          <div />
        </ProviderWorkspaceShell>
      );
      expect(screen.getByRole('link', { name: /Bảng kê hoa hồng/i })).toBeDefined();
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it('does not show a misleading zero request count while loading and shows retry after a timeout', async () => {
    vi.useFakeTimers();
    try {
      vi.mocked(ProviderBookingService.fetchBookingRequests).mockReturnValue(new Promise(() => {}));
      render(<ServiceBookingRequestsView />);

      expect(screen.queryByText(/^0 yêu cầu/i)).toBeNull();
      expect(screen.queryByRole('alert')).toBeNull();
      // KPI cards must not show a misleading 0 while the first load is pending.
      expect(screen.queryAllByText('0')).toHaveLength(0);

      await vi.advanceTimersByTimeAsync(20_000);

      expect(screen.getByRole('alert')).toBeDefined();
      expect(screen.queryAllByText('0')).toHaveLength(0);
      expect(screen.queryByText(/^0 yêu cầu/i)).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });

  describe.each([
    ['Hotel', 'ĐỐI TÁC LƯU TRÚ', { stays: true, services: false, availability: false }],
    ['Vehicle', 'ĐỐI TÁC THUÊ XE', { stays: false, services: true, availability: true }],
    ['Restaurant', 'ĐỐI TÁC NHÀ HÀNG', { stays: false, services: true, availability: true }],
  ])('workspace navigation for a %s provider', (category, badge, expected) => {
    it('shows the right entries, role badge and keeps commission statements hidden', () => {
      render(
        <ProviderWorkspaceShell providerCategory={category} businessName="Đối tác thử nghiệm">
          <div />
        </ProviderWorkspaceShell>
      );
      const has = (name: RegExp) => screen.queryAllByRole('link', { name }).length > 0;

      expect(has(/Yêu cầu đặt dịch vụ/i)).toBe(true);
      expect(has(/^Lưu trú$/i)).toBe(expected.stays);
      expect(has(/Dịch vụ của tôi/i)).toBe(expected.services);
      expect(has(/Lịch dịch vụ/i)).toBe(expected.availability);
      expect(has(/Bảng kê hoa hồng/i)).toBe(false);
      expect(screen.getAllByText(badge).length).toBeGreaterThan(0);
      expect(screen.getAllByText('Đối tác thử nghiệm').length).toBeGreaterThan(0);
    });
  });

  describe.each(['Hotel', 'Vehicle', 'Restaurant', undefined])('payment settings entry for provider category %s', (category) => {
    it('shows "Thanh toán" linking to /provider/payment-settings and marks it current on that page', () => {
      navMock.pathname = '/provider/payment-settings';
      render(
        <ProviderWorkspaceShell providerCategory={category}>
          <div />
        </ProviderWorkspaceShell>
      );
      const links = screen.getAllByRole('link', { name: /^Thanh toán$/i });
      expect(links.length).toBeGreaterThan(0);
      expect(links[0].getAttribute('href')).toBe('/provider/payment-settings');
      expect(links[0].getAttribute('aria-current')).toBe('page');
      const crumb = within(screen.getByRole('navigation', { name: 'Điều hướng' }));
      expect(crumb.getByText('Thanh toán').getAttribute('aria-current')).toBe('page');
      expect(crumb.queryByText('Yêu cầu đặt dịch vụ')).toBeNull();
    });
  });

  describe.each([['Hotel', true], ['Vehicle', false], ['Restaurant', false]])('rooms entry for a %s provider', (category, shown) => {
    it(shown ? 'shows "Phòng của tôi" for the hotel, pointing to the rooms page' : 'does not show a rooms entry', () => {
      navMock.pathname = '/provider/services';
      render(
        <ProviderWorkspaceShell providerCategory={category}>
          <div />
        </ProviderWorkspaceShell>
      );
      const links = screen.queryAllByRole('link', { name: /^Phòng của tôi$/i });
      expect(links.length > 0).toBe(shown);
      if (shown) {
        expect(links[0].getAttribute('href')).toBe('/provider/services');
        const crumb = within(screen.getByRole('navigation', { name: 'Điều hướng' }));
        expect(crumb.getByText('Phòng của tôi').getAttribute('aria-current')).toBe('page');
      }
    });
  });

  it('shows the payment settings entry in English too', () => {
    navMock.pathname = '/provider/payment-settings';
    render(
      <ProviderWorkspaceShell>
        <div />
      </ProviderWorkspaceShell>
    );
    fireEvent.click(screen.getByRole('button', { name: 'EN' }));
    expect(screen.getAllByRole('link', { name: /^Payments$/i })[0].getAttribute('href')).toBe('/provider/payment-settings');
  });

  it('asks for confirmation before signing out (audit 2026-12-02 bug #3)', async () => {
    const { webLogout } = await import('@/lib/authApi');
    render(
      <ProviderWorkspaceShell userName="Nguyen Van Minh" userEmail="minh@hoianhotel.vn">
        <div />
      </ProviderWorkspaceShell>
    );

    fireEvent.click(screen.getByRole('button', { name: /Đăng xuất/i }));

    const dialog = screen.getByRole('dialog', { name: 'Xác nhận đăng xuất' });
    expect(webLogout).not.toHaveBeenCalled();
    expect(navMock.replace).not.toHaveBeenCalled();

    fireEvent.click(within(dialog).getByRole('button', { name: 'Đăng xuất' }));

    await waitFor(() => expect(navMock.replace).toHaveBeenCalledWith('/sign-in'));
    expect(webLogout).toHaveBeenCalledTimes(1);
  });

  it('filters immediately when clicking a quick status tab', async () => {
    render(
      <ProviderWorkspaceShell>
        <ServiceBookingRequestsView />
      </ProviderWorkspaceShell>
    );

    await screen.findAllByText('SR-9');
    fireEvent.click(screen.getByRole('tab', { name: 'Đã xác nhận' }));

    await waitFor(() => {
      expect(ProviderBookingService.fetchBookingRequests).toHaveBeenLastCalledWith(
        expect.objectContaining({ status: 'Confirmed', page: 1 })
      );
    });
  });
});

describe('formatRemainingSla', () => {
  it('formats hours, days, minutes, and expired deadlines in vi and en', () => {
    const base = Date.parse('2026-11-25T10:00:00Z');
    expect(formatRemainingSla('2026-11-25T15:30:00Z', base, 'vi')).toEqual({
      text: 'Còn 5g 30p',
      isUrgent: true,
      isExpired: false,
    });
    expect(formatRemainingSla('2026-11-25T15:30:00Z', base, 'en')).toEqual({
      text: '5h 30m left',
      isUrgent: true,
      isExpired: false,
    });
    expect(formatRemainingSla('2026-11-27T13:00:00Z', base, 'vi')?.isUrgent).toBe(false);
    expect(formatRemainingSla('2026-11-25T09:00:00Z', base, 'vi')).toEqual({
      text: 'Đã hết hạn phản hồi',
      isUrgent: true,
      isExpired: true,
    });
    expect(formatRemainingSla(undefined, base, 'vi')).toBeNull();
  });
});
