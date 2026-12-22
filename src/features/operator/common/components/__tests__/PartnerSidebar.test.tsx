import { render, screen, fireEvent } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { PartnerSidebar } from '../PartnerSidebar';

vi.mock('next/navigation', () => ({
  useRouter: () => ({
    push: vi.fn(),
    replace: vi.fn(),
  }),
}));

describe('PartnerSidebar', () => {
  it('renders all primary workspace navigation items in Vietnamese', () => {
    render(<PartnerSidebar activeTab="dashboard" />);

    expect(screen.getByRole('link', { name: /Bảng điều khiển/i })).toBeDefined();
    expect(screen.getByRole('link', { name: /Gói tour/i })).toBeDefined();
    expect(screen.getByRole('link', { name: /Mã ưu đãi/i })).toBeDefined();
    expect(screen.getByRole('link', { name: /Đơn đặt chỗ/i })).toBeDefined();
    expect(screen.getByRole('link', { name: /Doanh thu/i })).toBeDefined();
    expect(screen.getByRole('link', { name: /Hoa hồng & Thanh toán/i })).toBeDefined();
    expect(screen.getByRole('link', { name: /Hồ sơ doanh nghiệp/i })).toBeDefined();
  });

  it('offers sign-out from the sidebar, which is the only menu on phones (audit 2026-12-02 bug #3)', () => {
    render(<PartnerSidebar activeTab="dashboard" onCloseMobile={() => {}} />);

    fireEvent.click(screen.getByRole('button', { name: 'Đăng xuất' }));

    expect(screen.getByRole('dialog', { name: 'Xác nhận đăng xuất' })).toBeDefined();
  });

  it('leaves sign-out to the header on the desktop sidebar', () => {
    render(<PartnerSidebar activeTab="dashboard" />);

    expect(screen.queryByRole('button', { name: 'Đăng xuất' })).toBeNull();
  });

  it('links to the safety alerts from every workspace page, without the demo flag', () => {
    const { rerender } = render(<PartnerSidebar activeTab="tours" />);
    const link = () => screen.getByRole('link', { name: /Cảnh báo an toàn/i });
    expect(link().getAttribute('href')).toBe('/partner/weather-safety-reviews');
    expect(link().getAttribute('aria-current')).toBeNull();

    rerender(<PartnerSidebar activeTab="weatherSafety" isDemo={true} />);
    expect(link().getAttribute('href')).toBe('/partner/weather-safety-reviews');
    expect(link().getAttribute('aria-current')).toBe('page');
  });

  it('shows how many safety alerts need attention only when there are some', () => {
    const { rerender } = render(<PartnerSidebar activeTab="tours" weatherAlertBadgeCount={0} />);
    expect(screen.getByRole('link', { name: /Cảnh báo an toàn/i }).textContent).not.toMatch(/\d/);

    rerender(<PartnerSidebar activeTab="tours" weatherAlertBadgeCount={3} />);
    expect(screen.getByRole('link', { name: /Cảnh báo an toàn/i }).textContent).toMatch(/3/);
  });

  it('marks the active tab with aria-current="page"', () => {
    render(<PartnerSidebar activeTab="tours" />);

    const toursLink = screen.getByRole('link', { name: /Gói tour/i });
    expect(toursLink.getAttribute('aria-current')).toBe('page');

    const dashboardLink = screen.getByRole('link', { name: /Bảng điều khiển/i });
    expect(dashboardLink.getAttribute('aria-current')).toBeNull();
  });

  it('appends demo=1 to operational links when isDemo is true', () => {
    render(<PartnerSidebar activeTab="dashboard" isDemo={true} />);

    expect(screen.getByRole('link', { name: /Gói tour/i }).getAttribute('href')).toBe('/partner/tours?demo=1');
    expect(screen.getByRole('link', { name: /Mã ưu đãi/i }).getAttribute('href')).toBe('/partner/coupons?demo=1');
    expect(screen.getByRole('link', { name: /Đơn đặt chỗ/i }).getAttribute('href')).toBe('/partner/bookings?demo=1');
    expect(screen.getByRole('link', { name: /Doanh thu/i }).getAttribute('href')).toBe('/partner/revenue?demo=1');
    expect(screen.getByRole('link', { name: /Hoa hồng & Thanh toán/i }).getAttribute('href')).toBe('/partner/commission-statements?demo=1');
  });

  it('keeps operational links clean without query param when isDemo is false', () => {
    render(<PartnerSidebar activeTab="dashboard" isDemo={false} />);

    expect(screen.getByRole('link', { name: /Gói tour/i }).getAttribute('href')).toBe('/partner/tours');
    expect(screen.getByRole('link', { name: /Mã ưu đãi/i }).getAttribute('href')).toBe('/partner/coupons');
    expect(screen.getByRole('link', { name: /Đơn đặt chỗ/i }).getAttribute('href')).toBe('/partner/bookings');
    expect(screen.getByRole('link', { name: /Doanh thu/i }).getAttribute('href')).toBe('/partner/revenue');
    expect(screen.getByRole('link', { name: /Hoa hồng & Thanh toán/i }).getAttribute('href')).toBe('/partner/commission-statements');
  });

  it('displays the provided operator name and initials', () => {
    render(<PartnerSidebar activeTab="dashboard" operatorName="Han River Travel Co." />);

    expect(screen.getByText('Han River Travel Co.')).toBeDefined();
    expect(screen.getByText('HA')).toBeDefined();
  });

  it('invokes onCloseMobile when a navigation item is clicked', () => {
    const handleClose = vi.fn();
    render(<PartnerSidebar activeTab="dashboard" onCloseMobile={handleClose} />);

    const toursLink = screen.getByRole('link', { name: /Gói tour/i });
    fireEvent.click(toursLink);

    expect(handleClose).toHaveBeenCalledTimes(1);
  });

  it('links to partner messages without appending demo=1', () => {
    const { rerender } = render(<PartnerSidebar activeTab="dashboard" isDemo={true} />);
    const link = () => screen.getByRole('link', { name: /Nhóm tour & Tin nhắn/i });
    expect(link().getAttribute('href')).toBe('/partner/messages');
    expect(link().getAttribute('aria-current')).toBeNull();

    rerender(<PartnerSidebar activeTab="messages" isDemo={true} />);
    expect(link().getAttribute('aria-current')).toBe('page');
  });

  it('keeps Kết nối payOS and omits the duplicate Tài khoản nhận tiền tab', () => {
    render(<PartnerSidebar activeTab="dashboard" />);

    const payosLink = screen.getByRole('link', { name: /Kết nối payOS/i });
    expect(payosLink.getAttribute('href')).toBe('/partner/payment-settings');

    expect(screen.queryByRole('link', { name: /Tài khoản nhận tiền/i })).toBeNull();
    const hrefs = screen.getAllByRole('link').map((el) => el.getAttribute('href'));
    expect(hrefs).not.toContain('/partner/payouts');
  });
});
