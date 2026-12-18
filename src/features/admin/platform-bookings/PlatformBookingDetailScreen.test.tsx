import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const { replaceMock, fetchDetailMock } = vi.hoisted(() => ({
  replaceMock: vi.fn(),
  fetchDetailMock: vi.fn(),
}));

vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace: replaceMock, push: vi.fn() }),
}));

vi.mock('./platformBookingsService', () => ({
  fetchPlatformBookingDetail: fetchDetailMock,
  PlatformBookingsError: class extends Error {
    constructor(public readonly status: number) {
      super('Error');
    }
  },
}));

import { PlatformBookingDetailScreen } from './PlatformBookingDetailScreen';

describe('PlatformBookingDetailScreen (Screen #27)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders full read-only traveler, tour, participant, transaction, and refund details', async () => {
    fetchDetailMock.mockResolvedValue({
      bookingId: 50,
      bookingCode: 'TM-BK-1001',
      status: 'Confirmed',
      paymentStatus: 'Paid',
      paymentFlow: 'OperatorDirect',
      quantity: 2,
      grossAmount: 2_000_000,
      discountAmount: 200_000,
      totalAmount: 1_800_000,
      paidAmount: 1_800_000,
      balanceAmount: 0,
      bookedAtUtc: '2026-12-01T08:00:00Z',
      paymentExpiresAtUtc: '2026-12-01T08:15:00Z',
      cancelledAtUtc: null,
      cancelReason: null,
      traveler: { userId: 10, fullName: 'Nguyen Van A', email: 'traveler@test.com', phoneNumber: '0901234567' },
      tour: {
        tourId: 30,
        title: 'Da Nang Heritage Day Tour',
        operatorUserId: 20,
        operatorName: 'Central Vietnam Tours',
        scheduleId: 40,
        startAtUtc: '2026-12-06T01:00:00Z',
        endAtUtc: '2026-12-06T09:00:00Z',
      },
      participants: [
        { participantId: 1, fullName: 'Nguyen Van A', participantType: 'Adult', email: 'traveler@test.com', phoneNumber: '0901234567' },
      ],
      transactions: [
        {
          transactionId: 60,
          gateway: 'PayOS',
          installmentType: 'Full',
          amount: 1_800_000,
          currency: 'VND',
          status: 'Success',
          createdAtUtc: '2026-12-01T08:01:00Z',
          succeededAtUtc: '2026-12-01T08:02:00Z',
        },
      ],
      refunds: [],
    });

    render(<PlatformBookingDetailScreen bookingId="50" />);

    expect(await screen.findByRole('heading', { name: 'Booking TM-BK-1001' })).toBeTruthy();
    expect(screen.getByText('Da Nang Heritage Day Tour')).toBeTruthy();
    expect(screen.getByText('Central Vietnam Tours')).toBeTruthy();
    expect(screen.getByText(/PayOS/)).toBeTruthy();
    expect(screen.getByText('No refund records.')).toBeTruthy();
  });
});
