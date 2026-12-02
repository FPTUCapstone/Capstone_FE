import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { DEMO_TOUR_DETAIL_HOI_AN } from '@/features/public/tours/data/tourDemoFixtures';
import type { TourDetailDto } from '@/features/public/tours/types/tour';
import type { BookingTripItem } from '@/features/trips/types/tripHistoryContract';
import { TripCard } from '@/features/trips/components/TripCard';
import { CheckoutResultView } from './CheckoutResultView';
import { TourBookingView } from './TourBookingView';

const TRAVELER_CONTEXT = {
  userId: 1,
  email: 'a@b.com',
  fullName: 'Nguyen Van A',
  role: 'Traveler' as const,
  status: 'Active' as const,
  applicationStatus: null,
  applicationUnresolved: false,
  accessToken: 'mock-token',
  accessTokenExpiresAtUtc: '2099-01-01T00:00:00Z',
};

const mockPush = vi.fn();
const mockSearchParams = new URLSearchParams('bookingId=501');

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: mockPush }),
  useSearchParams: () => mockSearchParams,
}));

const quoteBookingMock = vi.fn();
const createBookingMock = vi.fn();
vi.mock('../services/bookingApi', () => ({
  quoteBooking: (...args: unknown[]) => quoteBookingMock(...args),
  createBooking: (...args: unknown[]) => createBookingMock(...args),
}));

const getBookingPaymentStatusMock = vi.fn();
const createOrReusePaymentMock = vi.fn();
const cancelPendingPaymentMock = vi.fn();
vi.mock('../services/paymentApi', () => ({
  getBookingPaymentStatus: (...args: unknown[]) => getBookingPaymentStatusMock(...args),
  createOrReusePayment: (...args: unknown[]) => createOrReusePaymentMock(...args),
  cancelPendingPayment: (...args: unknown[]) => cancelPendingPaymentMock(...args),
}));

const DEPOSIT_TOUR: TourDetailDto = {
  ...DEMO_TOUR_DETAIL_HOI_AN,
  tourId: 'tour-dep-1',
  title: 'Tour Đặt Cọc Đà Nẵng',
  allowDeposit: true,
  depositPercent: 30,
  balanceDueDaysBeforeDeparture: 5,
  schedules: [
    {
      ...DEMO_TOUR_DETAIL_HOI_AN.schedules[0],
      scheduleId: 'sched-1',
      remainingSlots: 8,
      status: 'Available',
      bookable: true,
    },
  ],
};

describe('ISSUE-251 Web Deposit & Balance Flows', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    cleanup();
  });

  it('TourBookingView shows Deposit vs Full selector and displays deposit + balance breakdown', async () => {
    quoteBookingMock.mockImplementation(async (req: { paymentPlan?: string }) => ({
      tourId: 'tour-dep-1',
      tourScheduleId: 'sched-1',
      currency: 'VND',
      participantCounts: { adult: 1, child: 0, infant: 0 },
      priceBreakdown: [{ participantType: 'Adult', quantity: 1, unitPrice: 1_000_000, lineAmount: 1_000_000 }],
      subtotalAmount: 1_000_000,
      discountAmount: 0,
      totalAmount: 1_000_000,
      remainingSlots: 8,
      allowDeposit: true,
      depositEligible: true,
      depositPercent: 30,
      balanceDueDaysBeforeDeparture: 5,
      balanceDueAtUtc: '2026-12-15T01:00:00Z',
      selectedPaymentPlan: req.paymentPlan === 'Full' ? 'Full' : 'Deposit',
      amountDueNow: req.paymentPlan === 'Full' ? 1_000_000 : 300_000,
      depositAmount: 300_000,
      balanceAmount: req.paymentPlan === 'Full' ? 0 : 700_000,
    }));

    render(
      <TourBookingView
        tour={DEPOSIT_TOUR}
        userContext={TRAVELER_CONTEXT}
        profilePhone="0905123456"
      />,
    );

    await waitFor(() => {
      expect(screen.getByText(/Đặt cọc giữ chỗ \(30%\)/i)).toBeTruthy();
      expect(screen.getByText(/Thanh toán cọc hôm nay:/i)).toBeTruthy();
    });

    // Toggle to Full payment plan
    fireEvent.click(screen.getByRole('radio', { name: /Thanh toán toàn bộ \(100%\)/i }));
    await waitFor(() => {
      expect(quoteBookingMock).toHaveBeenLastCalledWith(
        expect.objectContaining({ paymentPlan: 'Full' }),
        'tour-dep-1',
        expect.anything(),
      );
    });
  });

  it('TourBookingView shows full-payment-required notice when deposit deadline passed', async () => {
    quoteBookingMock.mockResolvedValue({
      tourId: 'tour-dep-1',
      tourScheduleId: 'sched-1',
      currency: 'VND',
      participantCounts: { adult: 1, child: 0, infant: 0 },
      priceBreakdown: [{ participantType: 'Adult', quantity: 1, unitPrice: 1_000_000, lineAmount: 1_000_000 }],
      subtotalAmount: 1_000_000,
      discountAmount: 0,
      totalAmount: 1_000_000,
      remainingSlots: 8,
      allowDeposit: true,
      depositEligible: false,
      depositIneligibleReason: 'BalanceDeadlinePassed',
      selectedPaymentPlan: 'Full',
      amountDueNow: 1_000_000,
      depositAmount: null,
      balanceAmount: 0,
    });

    render(
      <TourBookingView
        tour={DEPOSIT_TOUR}
        userContext={TRAVELER_CONTEXT}
        profilePhone="0905123456"
      />,
    );

    await waitFor(() => {
      expect(screen.getByText(/Đã qua hạn đặt cọc cho chuyến khởi hành này/i)).toBeTruthy();
    });
  });

  it('CheckoutResultView renders DepositPaid state with remaining balance and pay-balance CTA (no e-ticket)', async () => {
    getBookingPaymentStatusMock.mockResolvedValue({
      bookingId: 501,
      bookingCode: 'BK-20261202-00501',
      bookingStatus: 'DepositPaid',
      paymentStatus: 'DepositPaid',
      paymentPlan: 'Deposit',
      paidAmount: 300_000,
      remainingAmount: 700_000,
      balanceAmount: 700_000,
      balanceDueAtUtc: '2026-12-15T01:00:00Z',
      canPayBalance: true,
    });

    render(<CheckoutResultView />);

    await waitFor(() => {
      expect(screen.getByText('Đặt Cọc Thành Công!')).toBeTruthy();
      expect(screen.getByText(/Vé điện tử QR sẽ được phát hành ngay sau khi bạn tất toán đủ số dư/i)).toBeTruthy();
      expect(screen.getByRole('button', { name: /Thanh toán số dư ngay/i })).toBeTruthy();
    });
    expect(screen.queryByText('Xem vé điện tử')).toBeNull();
  });

  it('TripCard renders DepositPaid status badge, remaining balance, and pay-balance link', () => {
    const item: BookingTripItem = {
      kind: 'commerceBooking',
      id: '501',
      tripType: 'TourBooking',
      tab: 'Upcoming',
      title: 'Tour Đặt Cọc Đà Nẵng',
      departureAtUtc: '2026-12-20T01:00:00Z',
      status: 'DepositPaid',
      bookingCode: 'BK-20261202-00501',
      participantCount: 1,
      totalAmount: 1_000_000,
      paymentPlan: 'Deposit',
      paymentStatus: 'DepositPaid',
      paidAmount: 300_000,
      remainingAmount: 700_000,
      balanceDueAtUtc: '2026-12-15T01:00:00Z',
      reviewableRecord: { kind: 'commerceBooking', id: '501' },
      actions: {
        canReview: false,
        canViewETicket: false,
        ticketId: null,
        canViewRefund: false,
        canPayBalance: true,
      },
      review: { exists: false },
    };

    render(<TripCard item={item} onOpenDetail={vi.fn()} />);

    expect(screen.getByText('Đã đặt cọc · Chờ tất toán')).toBeTruthy();
    expect(screen.getByText(/Vé điện tử QR sẽ được mở sau khi tất toán số dư/i)).toBeTruthy();
    const payLink = screen.getByRole('link', { name: /Thanh toán số dư/i });
    expect(payLink.getAttribute('href')).toBe('/bookings/501/pay');
  });
});
