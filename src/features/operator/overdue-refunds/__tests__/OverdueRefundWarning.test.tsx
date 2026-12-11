import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';

import { OverdueRefundWarning } from '../OverdueRefundWarning';
import { getOverdueRefundSummary, type OverdueRefundSummary } from '../overdueRefundService';

vi.mock('../overdueRefundService', () => ({ getOverdueRefundSummary: vi.fn() }));

const CLEAR: OverdueRefundSummary = {
  unsettledCount: 0,
  unsettledAmountVnd: 0,
  newBookingsSuspended: false,
  countedTowardLock: 0,
  lockThreshold: 3,
  lockWindowDays: 90,
  nextTransferDeadlineAtUtc: null,
};

const show = (overrides: Partial<OverdueRefundSummary> = {}) => {
  vi.mocked(getOverdueRefundSummary).mockResolvedValue({ ...CLEAR, ...overrides });
  return render(<OverdueRefundWarning />);
};

beforeEach(() => {
  vi.clearAllMocks();
});

describe('TM-246 overdue refund transfer warning', () => {
  it('shows nothing when no transfer needs attention', async () => {
    const { container } = show();

    await waitFor(() => expect(getOverdueRefundSummary).toHaveBeenCalled());
    expect(container.textContent).toBe('');
  });

  it('alerts that new bookings are suspended and how close the account is to a lock', async () => {
    show({ unsettledCount: 2, unsettledAmountVnd: 750000, newBookingsSuspended: true, countedTowardLock: 2 });

    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toContain('tạm ngừng nhận đơn đặt tour mới');
    expect(alert.textContent).toContain('2 khoản tiền hoàn (750.000 VNĐ)');
    expect(alert.textContent).toContain('từ 3 khoản quá hạn trong 90 ngày');
    expect(alert.textContent).toContain('có 2 khoản được tính');
  });

  it('does not mention the lock when no overdue transfer counts toward it', async () => {
    show({ unsettledCount: 4, unsettledAmountVnd: 55000, newBookingsSuspended: true });

    expect((await screen.findByRole('alert')).textContent).not.toContain('khoá tự động');
  });

  it('shows the next deadline in Vietnam time as a status notice', async () => {
    show({ nextTransferDeadlineAtUtc: '2026-12-14T18:30:00Z' });

    const notice = await screen.findByRole('status');
    expect(notice.textContent).toContain('01:30');
    expect(notice.textContent).toContain('15/12/2026');
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('stays hidden when loading fails, so the dashboard is never blocked', async () => {
    vi.mocked(getOverdueRefundSummary).mockRejectedValue(new Error('down'));
    const { container } = render(<OverdueRefundWarning />);

    await waitFor(() => expect(getOverdueRefundSummary).toHaveBeenCalled());
    expect(container.textContent).toBe('');
  });

  it('links to the refund list so the operator can act', async () => {
    show({ unsettledCount: 1, newBookingsSuspended: true });

    const link = await screen.findByRole('link', { name: 'Xem yêu cầu hoàn tiền' });
    expect(link.getAttribute('href')).toBe('/partner/refunds');
  });
});
