import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const api = vi.hoisted(() => ({
  fetchBookingCancellationPreview: vi.fn(),
  submitBookingCancellation: vi.fn(),
}));

vi.mock('../services/cancellationApi', () => api);

import { BookingCancelDialog } from './BookingCancelDialog';

const participants = [
  { participantId: 11, fullName: 'Nguyễn An', participantType: 'Adult', isCancelled: false, cancelledAtUtc: null, paidShare: 900000 },
  { participantId: 12, fullName: 'Trần Bình', participantType: 'Adult', isCancelled: false, cancelledAtUtc: null, paidShare: 900000 },
  { participantId: 13, fullName: 'Nguyễn Cúc', participantType: 'Child', isCancelled: false, cancelledAtUtc: null, paidShare: 450000 },
];

function preview(overrides: Record<string, unknown> = {}) {
  return {
    ok: true as const,
    data: {
      bookingId: 42,
      canCancel: true,
      blockingReasonCode: null,
      blockingReason: null,
      estimatedRefundAmount: 2250000,
      refundStatus: 'PendingOperatorConfirmation',
      bookingStatus: 'Confirmed',
      paymentStatus: 'Paid',
      tourTitle: 'Huế 2N1Đ',
      totalAmount: 2250000,
      participants,
      partialCancellationAvailable: true,
      partialUnavailableReason: null,
      scope: 'Full',
      refundBaseAmount: 2250000,
      refundPercent: 100,
      ...overrides,
    },
  };
}

describe('BookingCancelDialog — BR-158 partial cancellation', () => {
  beforeEach(() => {
    api.fetchBookingCancellationPreview.mockReset();
    api.submitBookingCancellation.mockReset();
  });

  it('lets the traveller cancel one participant and previews only that share', async () => {
    api.fetchBookingCancellationPreview
      .mockResolvedValueOnce(preview())
      .mockResolvedValueOnce(preview({ scope: 'Partial', refundBaseAmount: 900000, refundPercent: 50, estimatedRefundAmount: 450000 }));
    api.submitBookingCancellation.mockResolvedValueOnce({
      ok: true,
      data: { bookingId: 42, status: 'Confirmed', refundAmount: 450000, refundStatus: 'Pending', cancelledParticipantIds: [12], remainingQuantity: 2 },
    });
    const onCancelled = vi.fn();
    render(<BookingCancelDialog bookingId="42" onClose={vi.fn()} onCancelled={onCancelled} />);

    fireEvent.click(await screen.findByRole('radio', { name: 'Hủy bớt người' }));
    fireEvent.click(screen.getByRole('checkbox', { name: /Trần Bình/ }));

    await waitFor(() => expect(screen.getByTestId('cancel-refund-amount').textContent).toContain('450.000'));
    expect(api.fetchBookingCancellationPreview).toHaveBeenLastCalledWith('42', [12]);

    fireEvent.click(screen.getByRole('button', { name: 'Xác nhận hủy bớt' }));

    await waitFor(() => expect(onCancelled).toHaveBeenCalled());
    expect(api.submitBookingCancellation).toHaveBeenCalledWith(
      '42',
      expect.objectContaining({ participantIds: [12] }),
      expect.any(String),
    );
  });

  it('does not allow selecting every participant in partial mode', async () => {
    api.fetchBookingCancellationPreview.mockResolvedValue(preview({ scope: 'Partial' }));
    render(<BookingCancelDialog bookingId="42" onClose={vi.fn()} onCancelled={vi.fn()} />);

    fireEvent.click(await screen.findByRole('radio', { name: 'Hủy bớt người' }));
    for (const name of [/Nguyễn An/, /Trần Bình/, /Nguyễn Cúc/]) {
      fireEvent.click(screen.getByRole('checkbox', { name }));
    }

    expect(screen.getByText(/Phải còn ít nhất một hành khách/)).toBeTruthy();
    expect((screen.getByRole('button', { name: 'Xác nhận hủy bớt' }) as HTMLButtonElement).disabled).toBe(true);
    expect(api.fetchBookingCancellationPreview).not.toHaveBeenCalledWith('42', [11, 12, 13]);
  });

  it('hides the partial option when the booking is not eligible', async () => {
    api.fetchBookingCancellationPreview.mockResolvedValueOnce(
      preview({ partialCancellationAvailable: false, partialUnavailableReason: 'Chỉ có thể hủy bớt người khi đơn đã thanh toán đủ.' }),
    );
    render(<BookingCancelDialog bookingId="42" onClose={vi.fn()} onCancelled={vi.fn()} />);

    await screen.findByTestId('cancel-refund-amount');
    expect(screen.queryByRole('radio', { name: 'Hủy bớt người' })).toBeNull();
  });
});
