import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { ServiceConfirmationSlip } from './ServiceConfirmationSlip';
import type { TravelerServiceBookingItem } from './commercialServiceApi';

afterEach(cleanup);

const item = (over: Partial<TravelerServiceBookingItem> = {}): TravelerServiceBookingItem => ({
  id: 7, requestCode: 'SR-7', serviceName: 'Honda Vision', serviceCategory: 'Vehicle', status: 'Confirmed', quantity: 1,
  startsAt: '2026-12-24T01:00:00Z', estimatedAmount: 300000, paymentPolicy: 'Full', amountDueOnline: 300000,
  amountPaid: 300000, cancellationPolicySummary: 'Mang theo GPLX bản gốc.', ...over,
});

describe('Confirmation slip shows the terms agreed for this booking (TM-253 D3)', () => {
  it('says when the terms were frozen and shows the TripMate table with the provider text as a note', () => {
    render(<ServiceConfirmationSlip item={item({ termsSavedAtUtc: '2026-12-22T01:05:00Z', cancellationRule: 'Tiered48h24h' })} />);
    expect(screen.getByText(/Điều kiện đã chốt lúc/)).toBeDefined();
    expect(screen.getByText('Chính sách hủy của TripMate')).toBeDefined();
    expect(screen.getByText(/Hủy từ 48 giờ trở lên/)).toBeDefined();
    expect(screen.getByText('Lưu ý từ đối tác')).toBeDefined();
    expect(screen.queryByText('Chính sách hủy:')).toBeNull();
  });

  it('warns that an older booking shows the provider details as they are now', () => {
    render(<ServiceConfirmationSlip item={item({ paymentPolicy: 'PayAtVenue', amountDueOnline: 0, amountPaid: 0 })} />);
    expect(screen.getByText(/theo thông tin hiện tại của đối tác/)).toBeDefined();
    expect(screen.getByText(/Hủy miễn phí trước giờ bắt đầu/)).toBeDefined();
  });
});
