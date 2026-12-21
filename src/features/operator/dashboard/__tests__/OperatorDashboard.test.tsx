import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import type { ReactNode } from 'react';
import { OperatorDashboard } from '../OperatorDashboard';

vi.mock('@/features/auth/session/useWebSession', () => ({ useWebSession: () => ({ context: { userId: 7, fullName: 'Đối tác' } }) }));
vi.mock('@/features/operator/common/components/PartnerWorkspaceLayout', () => ({
  PartnerWorkspaceLayout: ({ children }: { children: ReactNode }) => <main>{children}</main>,
}));
vi.mock('../OperatorOnboardingChecklist', () => ({ OperatorOnboardingChecklist: () => null }));
vi.mock('@/features/operator/overdue-refunds/OverdueRefundWarning', () => ({ OverdueRefundWarning: () => null }));

const metrics = {
  asOfUtc: '2026-12-20T18:00:00Z',
  monthlyBookingCount: 9, monthlyNetAmount: 2240000, activeCouponCount: 2,
  pendingPaymentCount: 3, pendingPayoutAmount: 120000, unscheduledTourCount: 4,
  upcomingDepartureCount: 1, refundsDueSoonCount: 1,
  nextDepartures: [{ tourId: 180, scheduleId: 42, title: 'Tour Hội An', startAtUtc: '2026-12-21T18:30:00Z' }],
};

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

it('links to the business profile, outstanding work and the correct departure in Vietnam time', async () => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json(metrics)));
  render(<OperatorDashboard />);
  const link = await screen.findByRole('link', { name: /Tour Hội An/ });
  expect(link.getAttribute('href')).toBe('/partner/bookings?tourId=180&scheduleId=42');
  expect(link.textContent).toContain('22/12');
  expect(link.textContent).toContain('01:30');
  expect(screen.getByRole('link', { name: 'Hồ sơ doanh nghiệp' }).getAttribute('href')).toBe('/partner/profile');
  expect(screen.getByRole('link', { name: /4 tour chưa có lịch/ }).getAttribute('href')).toBe('/partner/tours?filter=no-upcoming');
  expect(screen.getByRole('link', { name: /3 đơn chờ thanh toán/ }).getAttribute('href')).toBe('/partner/bookings?status=PendingPayment');
  expect(screen.getByRole('link', { name: /1 khoản hoàn/ }).getAttribute('href')).toBe('/partner/refunds');
  expect(screen.getByText(/2\.240\.000/)).toBeTruthy();
  expect(screen.getByText(/120\.000/)).toBeTruthy();
});

it('does not turn missing data into zero activity and can retry a valid empty result', async () => {
  const fetcher = vi.fn().mockResolvedValueOnce(Response.json({})).mockResolvedValueOnce(Response.json({
    ...metrics, upcomingDepartureCount: 0, nextDepartures: [], unscheduledTourCount: 0, refundsDueSoonCount: 0,
  }));
  vi.stubGlobal('fetch', fetcher);
  render(<OperatorDashboard />);
  const retry = await screen.findByRole('button', { name: 'Thử lại' });
  expect(screen.queryByText(/Chưa có đợt khởi hành/)).toBeNull();
  fireEvent.click(retry);
  expect(await screen.findByText(/Chưa có đợt khởi hành/)).toBeTruthy();
  expect(fetcher).toHaveBeenCalledTimes(2);
});
