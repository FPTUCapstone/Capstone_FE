import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';

import { OperatorDebtWarning } from '../OperatorDebtWarning';
import { getOutstandingDebt, type OperatorOutstandingDebt } from '../outstandingDebtService';

vi.mock('../outstandingDebtService', () => ({ getOutstandingDebt: vi.fn() }));

const NO_DEBT: OperatorOutstandingDebt = {
  hasOutstandingDebt: false,
  outstandingAmountVnd: 0,
  oldestIncurredAtUtc: null,
  autoLockAtUtc: null,
  daysUntilAutoLock: null,
};

function debt(daysUntilAutoLock: number): OperatorOutstandingDebt {
  return {
    hasOutstandingDebt: true,
    outstandingAmountVnd: 750000,
    oldestIncurredAtUtc: '2026-12-05T03:00:00Z',
    autoLockAtUtc: '2026-12-20T03:00:00Z',
    daysUntilAutoLock,
  };
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe('TM-246 Operator outstanding debt warning', () => {
  it('shows nothing when the operator has no outstanding debt', async () => {
    vi.mocked(getOutstandingDebt).mockResolvedValue(NO_DEBT);
    const { container } = render(<OperatorDebtWarning />);

    await waitFor(() => expect(getOutstandingDebt).toHaveBeenCalled());
    expect(container.textContent).toBe('');
  });

  it('trusts hasOutstandingDebt: stays hidden when it is false even if stale dates are present', async () => {
    vi.mocked(getOutstandingDebt).mockResolvedValue({ ...debt(3), hasOutstandingDebt: false });
    const { container } = render(<OperatorDebtWarning />);

    await waitFor(() => expect(getOutstandingDebt).toHaveBeenCalled());
    expect(container.textContent).toBe('');
  });

  it('shows the amount, the lock date and the days left as a status notice', async () => {
    vi.mocked(getOutstandingDebt).mockResolvedValue(debt(11));
    render(<OperatorDebtWarning />);

    const notice = await screen.findByRole('status');
    expect(notice.textContent).toContain('750.000');
    expect(notice.textContent).toContain('20/12/2026');
    expect(notice.textContent).toContain('còn 11 ngày');
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('escalates to an alert when 5 days or fewer are left', async () => {
    vi.mocked(getOutstandingDebt).mockResolvedValue(debt(5));
    render(<OperatorDebtWarning />);

    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toContain('còn 5 ngày');
    expect(screen.queryByRole('status')).toBeNull();
  });

  it('says the lock is due today when no days are left', async () => {
    vi.mocked(getOutstandingDebt).mockResolvedValue(debt(0));
    render(<OperatorDebtWarning />);

    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toContain('trong hôm nay');
  });

  it('stays hidden when loading the debt fails, so the dashboard is never blocked', async () => {
    vi.mocked(getOutstandingDebt).mockRejectedValue(new Error('down'));
    const { container } = render(<OperatorDebtWarning />);

    await waitFor(() => expect(getOutstandingDebt).toHaveBeenCalled());
    expect(container.textContent).toBe('');
  });

  it('links to the commission and payment page so the operator can act', async () => {
    vi.mocked(getOutstandingDebt).mockResolvedValue(debt(11));
    render(<OperatorDebtWarning />);

    const link = await screen.findByRole('link', { name: /Xem đối soát/ });
    expect(link.getAttribute('href')).toBe('/partner/commission-statements');
  });
});
