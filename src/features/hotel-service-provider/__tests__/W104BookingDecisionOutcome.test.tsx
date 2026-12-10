import { beforeEach, describe, expect, it, vi } from 'vitest';

import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';

import { BookingDecisionOutcomeView } from '../components/w104/BookingDecisionOutcomeView';

import { ToastProvider } from '../components/common/Toast';

import { ProviderBookingService } from '../services/providerBookingService';

import { testBooking } from './testBooking';
import { WorkflowError } from '../services/workflowClient';

vi.mock('../services/providerBookingService', () => ({ ProviderBookingService: { getBookingRequestById: vi.fn(), submitDecision: vi.fn(), recordOutcome: vi.fn(), cancelBooking: vi.fn(), confirmRefund: vi.fn() } }));

const navigation = vi.hoisted(() => ({ push: vi.fn(), replace: vi.fn() }));
vi.mock('next/navigation', () => ({ useRouter: () => navigation }));

const renderView = () => render(<ToastProvider><BookingDecisionOutcomeView id="9" /></ToastProvider>);

beforeEach(() => { vi.resetAllMocks(); vi.mocked(ProviderBookingService.getBookingRequestById).mockResolvedValue({ ...testBooking }); });

describe('UC79–80 request decisions and outcomes', () => {
  it('leaves navigation alone when a pending decision finishes after the view closes', async () => {
    let complete!: (booking: typeof testBooking) => void;
    vi.mocked(ProviderBookingService.submitDecision).mockReturnValue(new Promise(resolve => { complete = resolve; }));
    const view = renderView();
    fireEvent.click(await screen.findByRole('button', { name: /Confirm Request/i }));
    fireEvent.click(screen.getByRole('button', { name: /Confirm Acceptance/i }));
    await waitFor(() => expect(ProviderBookingService.submitDecision).toHaveBeenCalledTimes(1));
    view.unmount();
    await act(async () => { complete({ ...testBooking, status: 'Confirmed' }); });
    expect(navigation.push).not.toHaveBeenCalled();
  });

  it.each(['10000000000', '123.456'])('rejects unsupported actual amount %s before sending an outcome', async amount => {
    vi.mocked(ProviderBookingService.getBookingRequestById).mockResolvedValue({ ...testBooking, status: 'Confirmed' });
    renderView();
    await screen.findByRole('button', { name: /Mark Service Completed/i });
    fireEvent.change(screen.getByLabelText(/Actual Amount Collected/i), { target: { value: amount } });
    fireEvent.click(screen.getByRole('button', { name: /Mark Service Completed/i }));
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(ProviderBookingService.recordOutcome).not.toHaveBeenCalled();
    expect(screen.getByText(/entered value is out of the allowed range/i)).toBeDefined();
  });

  it('closes manual outcomes at the automatic-completion deadline', async () => {
    vi.mocked(ProviderBookingService.getBookingRequestById).mockResolvedValue({
      ...testBooking, status: 'Confirmed', autoCompleteAtUtc: '2020-01-04T17:00:00Z',
    });
    renderView();
    expect(await screen.findByText(/outcome recording window has ended/i)).toBeDefined();
    expect(screen.queryByRole('button', { name: /Mark Service Completed/i })).toBeNull();
    expect(screen.queryByRole('button', { name: /Mark Guest No-Show/i })).toBeNull();
  });

  it('uses service terminology for vehicle and restaurant requests', async () => {
    vi.mocked(ProviderBookingService.getBookingRequestById).mockResolvedValue({
      ...testBooking, status: 'Confirmed', serviceName: 'Motorbike rental',
    });
    renderView();
    expect(await screen.findByRole('button', { name: /Mark Service Completed/i })).toBeDefined();
    expect(screen.queryByText(/Stay Details/i)).toBeNull();
  });


  it('requires confirmation and submits the current row version', async () => {

    vi.mocked(ProviderBookingService.submitDecision).mockResolvedValue({ ...testBooking, status: 'Confirmed', rowVersion: 'new=' });

    renderView();

    fireEvent.click(await screen.findByRole('button', { name: /Confirm Request/i }));

    expect(ProviderBookingService.submitDecision).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: /Confirm Acceptance/i }));

    await waitFor(() => expect(ProviderBookingService.submitDecision).toHaveBeenCalledWith('9', { decision: 'Confirmed', rowVersion: testBooking.rowVersion }));

  });

  it('requires a rejection reason and supports Escape dismissal', async () => {

    renderView();

    fireEvent.click(await screen.findByRole('button', { name: /Reject Request/i }));

    fireEvent.click(screen.getByRole('button', { name: /Decline Request/i }));

    expect(ProviderBookingService.submitDecision).not.toHaveBeenCalled();

    expect(screen.getByText('Rejection reason cannot be blank.')).toBeDefined();

    fireEvent.keyDown(document, { key: 'Escape' });

    expect(screen.queryByRole('dialog')).toBeNull();

  });

  it('uses server eligibility and records a positive actual amount', async () => {

    vi.mocked(ProviderBookingService.getBookingRequestById).mockResolvedValue({ ...testBooking, status: 'Confirmed' });

    vi.mocked(ProviderBookingService.recordOutcome).mockResolvedValue({ ...testBooking, status: 'Completed', actualAmount: 100000, commissionAmount: 10000 });

    renderView();

    fireEvent.click(await screen.findByRole('button', { name: /Mark Service Completed/i }));

    fireEvent.click(screen.getByRole('button', { name: /Confirm Completion/i }));

    await waitFor(() => expect(ProviderBookingService.recordOutcome).toHaveBeenCalledWith('9', { outcome: 'Completed', actualAmount: 100000, rowVersion: testBooking.rowVersion }));

    expect(await screen.findByText('Outcome recorded.')).toBeDefined();

  });

  it('keeps outcomes locked before the server eligibility timestamp', async () => {

    vi.mocked(ProviderBookingService.getBookingRequestById).mockResolvedValue({ ...testBooking, status: 'Confirmed', outcomeAvailableAtUtc: '2099-01-01T00:00:00Z' });

    renderView();

    expect(await screen.findByText(/Outcome Recording Locked/i)).toBeDefined();

    expect(screen.queryByRole('button', { name: /Mark Service Completed/i })).toBeNull();

  });

});

const prepaid = {
  ...testBooking, status: 'AwaitingPayment' as const, paymentPolicy: 'Full' as const, amountDueOnline: 100000, amountPaid: 0,
  paymentStatus: 'Unpaid' as const, paymentDeadlineUtc: '2099-01-01T10:00:00Z', rowVersion: 'AAAAAAAC=',
};
const load = (booking: object) => vi.mocked(ProviderBookingService.getBookingRequestById).mockResolvedValue(booking as never);

describe('TM-231 S4 prepaid booking detail', () => {
  it('shows the online payment panel and the payment step only for a prepaid booking', async () => {
    load(prepaid);
    const view = renderView();
    expect(await screen.findByRole('heading', { name: 'Online payment' })).toBeDefined();
    const panel = within(screen.getByRole('heading', { name: 'Online payment' }).closest('section')!);
    expect(panel.getByText('Pay in full online')).toBeDefined();
    expect(panel.getByText('Unpaid')).toBeDefined();
    expect(panel.getByText(/100\.000/)).toBeDefined();
    expect(within(screen.getByRole('list', { name: 'Request lifecycle' })).getAllByRole('listitem')).toHaveLength(5);
    expect(screen.getByText('3. Awaiting payment')).toBeDefined();
    view.unmount();

    load({ ...testBooking, status: 'Confirmed' });
    renderView();
    await screen.findByRole('button', { name: /Mark Service Completed/i });
    expect(screen.queryByRole('heading', { name: 'Online payment' })).toBeNull();
    expect(within(screen.getByRole('list', { name: 'Request lifecycle' })).getAllByRole('listitem')).toHaveLength(4);
    expect(screen.getByText(/pays the provider directly/i)).toBeDefined();
  });

  it('tells the provider the traveler must pay before the deadline when accepting a prepaid request', async () => {
    load({ ...prepaid, status: 'PendingConfirmation', amountDueOnline: 100000 });
    renderView();
    fireEvent.click(await screen.findByRole('button', { name: /Confirm Request/i }));
    expect(screen.getByText(/must pay online before the deadline/i)).toBeDefined();
  });

  it('shows the payment deadline and replaces the direct-payment notice for a prepaid booking', async () => {
    load(prepaid);
    renderView();
    await screen.findByRole('heading', { name: 'Online payment' });
    expect(screen.queryByText(/pays the provider directly/i)).toBeNull();
    expect(screen.getByText(/into your payOS channel/i)).toBeDefined();
    expect(screen.getByText('Payment deadline')).toBeDefined();
  });

  describe('cancelling', () => {
    it.each(['AwaitingPayment', 'Confirmed'])('is offered on a %s booking', async (status) => {
      load({ ...prepaid, status });
      renderView();
      expect(await screen.findByRole('button', { name: 'Cancel this request' })).toBeDefined();
    });
    it.each(['PendingConfirmation', 'Completed', 'Cancelled', 'Rejected', 'PaymentExpired'])('is not offered on a %s booking', async (status) => {
      load({ ...testBooking, status });
      renderView();
      await screen.findByText('SR-9');
      expect(screen.queryByRole('button', { name: 'Cancel this request' })).toBeNull();
    });
    it('needs a reason, trims it and sends the row version', async () => {
      load(prepaid);
      vi.mocked(ProviderBookingService.cancelBooking).mockResolvedValue({ ...prepaid, status: 'Cancelled' } as never);
      renderView();
      fireEvent.click(await screen.findByRole('button', { name: 'Cancel this request' }));
      const dialog = within(screen.getByRole('alertdialog'));
      fireEvent.click(dialog.getByRole('button', { name: 'Confirm cancellation' }));
      expect((await screen.findAllByRole('alert')).some((node) => /reason/i.test(node.textContent ?? ''))).toBe(true);
      expect(ProviderBookingService.cancelBooking).not.toHaveBeenCalled();
      const reason = dialog.getByLabelText(/Reason for cancelling/i) as HTMLTextAreaElement;
      expect(reason.maxLength).toBe(1000);
      fireEvent.change(reason, { target: { value: '   Phòng đang bảo trì   ' } });
      expect(dialog.getByText(`${'   Phòng đang bảo trì   '.length}/1000`)).toBeDefined();
      fireEvent.click(dialog.getByRole('button', { name: 'Confirm cancellation' }));
      await waitFor(() => expect(ProviderBookingService.cancelBooking).toHaveBeenCalledWith('9', { reason: 'Phòng đang bảo trì', rowVersion: 'AAAAAAAC=' }));
      await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
      expect(navigation.push).not.toHaveBeenCalled();
    });
    it('warns that a paid booking must be refunded in full', async () => {
      load({ ...prepaid, status: 'Confirmed', paymentStatus: 'Paid', amountPaid: 100000 });
      renderView();
      fireEvent.click(await screen.findByRole('button', { name: 'Cancel this request' }));
      expect(within(screen.getByRole('alertdialog')).getByText(/already paid .*100\.000.*refund the full amount/i)).toBeDefined();
    });
    it('does not warn about a refund when nothing was paid', async () => {
      load(prepaid);
      renderView();
      fireEvent.click(await screen.findByRole('button', { name: 'Cancel this request' }));
      expect(within(screen.getByRole('alertdialog')).queryByText(/refund the full amount/i)).toBeNull();
    });
    it('reloads the booking when it changed under the provider', async () => {
      load(prepaid);
      vi.mocked(ProviderBookingService.cancelBooking).mockRejectedValue(new WorkflowError('ServiceProviderRequest.VersionConflict', 409));
      renderView();
      fireEvent.click(await screen.findByRole('button', { name: 'Cancel this request' }));
      const dialog = within(screen.getByRole('alertdialog'));
      fireEvent.change(dialog.getByLabelText(/Reason for cancelling/i), { target: { value: 'x' } });
      fireEvent.click(dialog.getByRole('button', { name: 'Confirm cancellation' }));
      expect(await screen.findByText(/Yêu cầu đã thay đổi/)).toBeDefined();
      await waitFor(() => expect(ProviderBookingService.getBookingRequestById).toHaveBeenCalledTimes(2));
    });
  });

  describe('refunds', () => {
    const pending = { ...prepaid, status: 'Cancelled', paymentStatus: 'Paid', amountPaid: 100000, refundStatus: 'Pending', refundAmount: 100000, cancelledBy: 'Provider', cancellationReason: 'Bảo trì' };
    it('shows the amount owed and confirms the transfer with a trimmed reference', async () => {
      load(pending);
      vi.mocked(ProviderBookingService.confirmRefund).mockResolvedValue({ ...pending, refundStatus: 'Completed', refundReference: 'FT123' } as never);
      renderView();
      const heading = await screen.findByRole('heading', { name: 'Refund' });
      const panel = within(heading.closest('section')!);
      expect(panel.getByText(/100\.000/)).toBeDefined();
      expect(panel.getByText(/Cancelled request/i)).toBeDefined();
      fireEvent.click(panel.getByRole('button', { name: 'Confirm refund sent' }));
      expect(await panel.findByRole('alert')).toBeDefined();
      expect(ProviderBookingService.confirmRefund).not.toHaveBeenCalled();
      const input = panel.getByLabelText(/Bank transfer reference/i) as HTMLInputElement;
      expect(input.maxLength).toBe(100);
      fireEvent.change(input, { target: { value: '  FT123  ' } });
      fireEvent.click(panel.getByRole('button', { name: 'Confirm refund sent' }));
      await waitFor(() => expect(ProviderBookingService.confirmRefund).toHaveBeenCalledWith('9', { reference: 'FT123', rowVersion: 'AAAAAAAC=' }));
      expect(await screen.findByText(/Refund completed/i)).toBeDefined();
      expect(screen.getByText('FT123')).toBeDefined();
      expect(screen.queryByLabelText(/Bank transfer reference/i)).toBeNull();
    });
    it('explains and reloads when the refund is already settled with another reference', async () => {
      load(pending);
      vi.mocked(ProviderBookingService.confirmRefund).mockRejectedValue(new WorkflowError('ServiceBooking.RefundNotPending', 409));
      renderView();
      const input = await screen.findByLabelText(/Bank transfer reference/i);
      fireEvent.change(input, { target: { value: 'FT9' } });
      fireEvent.click(screen.getByRole('button', { name: 'Confirm refund sent' }));
      expect(await screen.findByText(/Không có khoản hoàn đang chờ/)).toBeDefined();
      await waitFor(() => expect(ProviderBookingService.getBookingRequestById).toHaveBeenCalledTimes(2));
    });
    it('shows a completed refund read-only with its reference', async () => {
      load({ ...pending, refundStatus: 'Completed', refundReference: 'FT777' });
      renderView();
      expect(await screen.findByText(/Refund completed/i)).toBeDefined();
      expect(screen.getByText('FT777')).toBeDefined();
      expect(screen.queryByRole('button', { name: 'Confirm refund sent' })).toBeNull();
    });
    it('shows no refund panel when there is nothing to refund', async () => {
      load(prepaid);
      renderView();
      await screen.findByRole('heading', { name: 'Online payment' });
      expect(screen.queryByRole('heading', { name: 'Refund' })).toBeNull();
    });
    it('shows who cancelled and why on a cancelled booking', async () => {
      load(pending);
      renderView();
      await screen.findByRole('heading', { name: 'Refund' });
      expect(screen.getByText(/Cancelled by/i).textContent).toMatch(/Provider/);
      expect(screen.getByText('Bảo trì')).toBeDefined();
    });
  });

  describe('outcome of a prepaid booking', () => {
    it('hides the amount input and records completion without an amount', async () => {
      load({ ...prepaid, status: 'Confirmed', paymentStatus: 'Paid', amountPaid: 100000, estimatedAmount: 100000 });
      vi.mocked(ProviderBookingService.recordOutcome).mockResolvedValue({ ...prepaid, status: 'Completed' } as never);
      renderView();
      fireEvent.click(await screen.findByRole('button', { name: /Mark Service Completed/i }));
      expect(screen.queryByLabelText(/Actual Amount Collected/i)).toBeNull();
      expect(within(screen.getByRole('alertdialog')).getByText(/booked price/i)).toBeDefined();
      fireEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Confirm Completion' }));
      await waitFor(() => expect(ProviderBookingService.recordOutcome).toHaveBeenCalledTimes(1));
      const payload = vi.mocked(ProviderBookingService.recordOutcome).mock.calls[0][1];
      expect(payload).toEqual({ outcome: 'Completed', rowVersion: 'AAAAAAAC=' });
      expect('actualAmount' in payload).toBe(false);
    });
    it('keeps the amount input for a pay-at-venue booking', async () => {
      load({ ...testBooking, status: 'Confirmed' });
      renderView();
      await screen.findByRole('button', { name: /Mark Service Completed/i });
      expect(screen.getByLabelText(/Actual Amount Collected/i)).toBeDefined();
    });
  });
});
