import { beforeEach, describe, expect, it, vi } from 'vitest';

import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';

import { BookingDecisionOutcomeView } from '../components/w104/BookingDecisionOutcomeView';

import { ToastProvider } from '../components/common/Toast';

import { ProviderBookingService } from '../services/providerBookingService';

import { testBooking } from './testBooking';
import { WorkflowError } from '../services/workflowClient';
import { notifyServiceBookingRefresh } from '@/features/commercial-services/serviceBookingSync';

vi.mock('../services/providerBookingService', () => ({ ProviderBookingService: { getBookingRequestById: vi.fn(), submitDecision: vi.fn(), recordOutcome: vi.fn(), cancelBooking: vi.fn(), confirmRefund: vi.fn() } }));

const navigation = vi.hoisted(() => ({ push: vi.fn(), replace: vi.fn() }));
vi.mock('@/features/commercial-services/ServiceOps', () => ({
  ServiceOps: ({ onChange, onReload, refreshSignal }: { onChange: (row: unknown) => void; onReload?: () => void; refreshSignal?: number | string }) => (
    <div>
      <span data-testid="provider-ops-signal">{String(refreshSignal ?? '')}</span>
      <button onClick={() => onChange({ version: 'v2', state: { stage: 'Closed' } })}>Close record</button>
      <button onClick={onReload}>Reload ops</button>
    </div>
  ),
}));
vi.mock('@/features/commercial-services/ServiceChanges', () => ({
  ServiceChanges: ({ refreshSignal }: { refreshSignal?: number | string }) => (
    <div>
      <p>Change booking</p>
      <span data-testid="provider-changes-signal">{String(refreshSignal ?? '')}</span>
    </div>
  ),
}));
vi.mock('next/navigation', () => ({ useRouter: () => navigation }));

const renderView = () => render(<ToastProvider><BookingDecisionOutcomeView id="9" /></ToastProvider>);

beforeEach(() => { vi.resetAllMocks(); vi.mocked(ProviderBookingService.getBookingRequestById).mockResolvedValue({ ...testBooking }); });

describe('Provider cancellation follows the server (TM-253)', () => {
  it('hides the cancel action when the server says the booking cannot be cancelled', async () => {
    vi.mocked(ProviderBookingService.getBookingRequestById).mockResolvedValue({
      ...testBooking, status: 'Confirmed', useStage: 'Ready', canCancel: false });
    renderView();
    await screen.findByText('Change booking');
    expect(screen.queryByRole('button', { name: 'Hủy yêu cầu này' })).toBeNull();
  });

  it('offers the cancel action when the server allows it', async () => {
    vi.mocked(ProviderBookingService.getBookingRequestById).mockResolvedValue({
      ...testBooking, status: 'Confirmed', useStage: 'Ready', canCancel: true });
    renderView();
    expect(await screen.findByRole('button', { name: 'Hủy yêu cầu này' })).toBeDefined();
  });
});

describe('UC79–80 request decisions and outcomes', () => {
  it('reloads the final booking and drops change actions when settlement closes', async () => {
    vi.mocked(ProviderBookingService.getBookingRequestById)
      .mockResolvedValueOnce({ ...testBooking, status: 'Confirmed', useStage: 'Payment' })
      .mockResolvedValue({ ...testBooking, status: 'Completed', useStage: 'Closed' });
    renderView();
    fireEvent.click(await screen.findByText('Close record'));
    await waitFor(() => expect(ProviderBookingService.getBookingRequestById).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(screen.queryByText('Change booking')).toBeNull());
  });
  it('allows a no-show before checkout without offering completion or a charge', async () => {
    vi.mocked(ProviderBookingService.getBookingRequestById).mockResolvedValue({
      ...testBooking, status: 'Confirmed', noShowAvailableAtUtc: '2020-01-02T05:00:00Z',
      outcomeAvailableAtUtc: '2099-01-01T17:00:00Z',
    });
    renderView();
    await screen.findByRole('button', { name: /Đánh dấu Khách vắng mặt/i });
    expect(screen.queryByRole('button', { name: /Đánh dấu Hoàn thành dịch vụ/i })).toBeNull();
    expect(screen.queryByLabelText(/Tổng số tiền thực tế đã thu/i)).toBeNull();
  });

  it.each([
    { outcomeAvailableAtUtc: undefined },
    { autoCompleteAtUtc: undefined },
    { autoCompleteAtUtc: 'invalid' },
  ])('requests a reload instead of relying on a past pickup for an incomplete window %o', async fields => {
    vi.mocked(ProviderBookingService.getBookingRequestById).mockResolvedValue({
      ...testBooking, status: 'Confirmed', ...fields,
    });
    renderView();
    await screen.findByText(/Chưa mở ghi nhận kết quả/i);
    expect(screen.getByText(/tải lại chi tiết đơn/i)).toBeDefined();
    expect(screen.queryByRole('button', { name: /Đánh dấu Hoàn thành dịch vụ/i })).toBeNull();
  });

  it('leaves navigation alone when a pending decision finishes after the view closes', async () => {
    let complete!: (booking: typeof testBooking) => void;
    vi.mocked(ProviderBookingService.submitDecision).mockReturnValue(new Promise(resolve => { complete = resolve; }));
    const view = renderView();
    fireEvent.click(await screen.findByRole('button', { name: /Xác nhận tiếp nhận/i }));
    fireEvent.click(screen.getByRole('button', { name: /Xác nhận đồng ý/i }));
    await waitFor(() => expect(ProviderBookingService.submitDecision).toHaveBeenCalledTimes(1));
    view.unmount();
    await act(async () => { complete({ ...testBooking, status: 'Confirmed' }); });
    expect(navigation.push).not.toHaveBeenCalled();
  });

  it.each(['10000000000', '123.45', '0', '-1000'])('rejects unsupported actual amount %s before sending an outcome', async amount => {
    vi.mocked(ProviderBookingService.getBookingRequestById).mockResolvedValue({ ...testBooking, status: 'Confirmed' });
    renderView();
    await screen.findByRole('button', { name: /Đánh dấu Hoàn thành dịch vụ/i });
    fireEvent.change(screen.getByLabelText(/Tổng số tiền thực tế đã thu/i), { target: { value: amount } });
    fireEvent.click(screen.getByRole('button', { name: /Đánh dấu Hoàn thành dịch vụ/i }));
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(ProviderBookingService.recordOutcome).not.toHaveBeenCalled();
    expect(screen.getByRole('alert')).toBeDefined();
  });

  it('formats Vietnamese VND input for actual amount and submits the exact integer', async () => {
    vi.mocked(ProviderBookingService.getBookingRequestById).mockResolvedValue({ ...testBooking, status: 'Confirmed' });
    vi.mocked(ProviderBookingService.recordOutcome).mockResolvedValue({
      ...testBooking,
      status: 'Completed',
      actualAmount: 123456,
      commissionAmount: 12345,
    });
    renderView();
    await screen.findByRole('button', { name: /Đánh dấu Hoàn thành dịch vụ/i });
    const amountInput = screen.getByLabelText(/Tổng số tiền thực tế đã thu/i) as HTMLInputElement;
    expect(amountInput.value).toBe('100.000');

    fireEvent.change(amountInput, { target: { value: '123.456' } });
    expect(amountInput.value).toBe('123.456');

    fireEvent.click(screen.getByRole('button', { name: /Đánh dấu Hoàn thành dịch vụ/i }));
    fireEvent.click(screen.getByRole('button', { name: /Xác nhận hoàn thành/i }));

    await waitFor(() =>
      expect(ProviderBookingService.recordOutcome).toHaveBeenCalledWith('9', {
        outcome: 'Completed',
        actualAmount: 123456,
        rowVersion: testBooking.rowVersion,
      })
    );
  });

  it('closes manual outcomes at the automatic-completion deadline', async () => {
    vi.mocked(ProviderBookingService.getBookingRequestById).mockResolvedValue({
      ...testBooking, status: 'Confirmed', autoCompleteAtUtc: '2020-01-04T17:00:00Z',
    });
    renderView();
    expect(await screen.findByText(/Thời hạn tự ghi nhận kết quả đã kết thúc/i)).toBeDefined();
    expect(screen.queryByRole('button', { name: /Đánh dấu Hoàn thành dịch vụ/i })).toBeNull();
    expect(screen.queryByRole('button', { name: /Đánh dấu Khách vắng mặt/i })).toBeNull();
  });

  it('uses service terminology for vehicle and restaurant requests', async () => {
    vi.mocked(ProviderBookingService.getBookingRequestById).mockResolvedValue({
      ...testBooking, status: 'Confirmed', serviceName: 'Motorbike rental',
    });
    renderView();
    expect(await screen.findByRole('button', { name: /Đánh dấu Hoàn thành dịch vụ/i })).toBeDefined();
    expect(screen.queryByText(/Đặt phòng & Lưu trú/i)).toBeNull();
  });


  it('keeps decision dialogs and toasts free of hotel-only wording for every service type', async () => {
    vi.mocked(ProviderBookingService.submitDecision).mockResolvedValue({ ...testBooking, status: 'Rejected', rejectionReason: 'Hết chỗ' });
    renderView();
    expect((await screen.findByText(/sẵn sàng phục vụ/i)).textContent).not.toMatch(/phòng/i);
    fireEvent.click(screen.getByRole('button', { name: /Xác nhận tiếp nhận/i }));
    expect(screen.getByRole('alertdialog').textContent).not.toMatch(/phòng|lưu trú/i);
    fireEvent.keyDown(document, { key: 'Escape' });
    fireEvent.click(screen.getByRole('button', { name: /Từ chối yêu cầu/i }));
    const rejectDialog = screen.getByRole('alertdialog');
    expect(rejectDialog.textContent).not.toMatch(/phòng|khách sạn|lưu trú/i);
    expect((within(rejectDialog).getByRole('textbox') as HTMLTextAreaElement).placeholder).not.toMatch(/phòng|khách sạn/i);
    fireEvent.click(within(rejectDialog).getByRole('button', { name: /Hết chỗ trong khoảng thời gian đã chọn/i }));
    fireEvent.click(screen.getByRole('button', { name: /Xác nhận từ chối/i }));
    expect(await screen.findByText(/Đã từ chối yêu cầu đặt dịch vụ/i)).toBeDefined();
  });
  it('requires confirmation and submits the current row version', async () => {

    vi.mocked(ProviderBookingService.submitDecision).mockResolvedValue({ ...testBooking, status: 'Confirmed', rowVersion: 'new=' });

    renderView();

    fireEvent.click(await screen.findByRole('button', { name: /Xác nhận tiếp nhận/i }));

    expect(ProviderBookingService.submitDecision).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: /Xác nhận đồng ý/i }));

    await waitFor(() => expect(ProviderBookingService.submitDecision).toHaveBeenCalledWith('9', { decision: 'Confirmed', rowVersion: testBooking.rowVersion }));

  });

  it('requires a rejection reason and supports Escape dismissal', async () => {

    renderView();

    fireEvent.click(await screen.findByRole('button', { name: /Từ chối yêu cầu/i }));

    fireEvent.click(screen.getByRole('button', { name: /Xác nhận từ chối/i }));

    expect(ProviderBookingService.submitDecision).not.toHaveBeenCalled();

    expect(screen.getByText('Vui lòng cung cấp lý do từ chối yêu cầu.')).toBeDefined();

    fireEvent.keyDown(document, { key: 'Escape' });

    expect(screen.queryByRole('dialog')).toBeNull();

  });

  it('uses server eligibility and records a positive actual amount', async () => {

    vi.mocked(ProviderBookingService.getBookingRequestById).mockResolvedValue({ ...testBooking, status: 'Confirmed' });

    vi.mocked(ProviderBookingService.recordOutcome).mockResolvedValue({ ...testBooking, status: 'Completed', actualAmount: 100000, commissionAmount: 10000 });

    renderView();

    fireEvent.click(await screen.findByRole('button', { name: /Đánh dấu Hoàn thành dịch vụ/i }));

    fireEvent.click(screen.getByRole('button', { name: /Xác nhận hoàn thành/i }));

    await waitFor(() => expect(ProviderBookingService.recordOutcome).toHaveBeenCalledWith('9', { outcome: 'Completed', actualAmount: 100000, rowVersion: testBooking.rowVersion }));

    expect(await screen.findByText('Đã ghi nhận kết quả sử dụng dịch vụ.')).toBeDefined();

  });

  it('keeps outcomes locked before the server eligibility timestamp', async () => {

    vi.mocked(ProviderBookingService.getBookingRequestById).mockResolvedValue({ ...testBooking, status: 'Confirmed', outcomeAvailableAtUtc: '2099-01-01T00:00:00Z' });

    renderView();

    expect(await screen.findByText(/Chưa mở ghi nhận kết quả/i)).toBeDefined();

    expect(screen.queryByRole('button', { name: /Đánh dấu Hoàn thành dịch vụ/i })).toBeNull();

  });

});

const prepaid = {
  ...testBooking, status: 'AwaitingPayment' as const, paymentPolicy: 'Full' as const, amountDueOnline: 100000, amountPaid: 0,
  paymentStatus: 'Chưa thanh toán' as const, paymentDeadlineUtc: '2099-01-01T10:00:00Z', rowVersion: 'AAAAAAAC=',
};
const load = (booking: object) => vi.mocked(ProviderBookingService.getBookingRequestById).mockResolvedValue(booking as never);

describe('TM-231 S4 prepaid booking detail', () => {
  it('shows the online payment panel and the payment step only for a prepaid booking', async () => {
    load(prepaid);
    const view = renderView();
    expect(await screen.findByRole('heading', { name: 'Thanh toán trực tuyến' })).toBeDefined();
    const panel = within(screen.getByRole('heading', { name: 'Thanh toán trực tuyến' }).closest('section')!);
    expect(panel.getByText('Thanh toán trước toàn bộ')).toBeDefined();
    expect(panel.getByText('Chưa thanh toán')).toBeDefined();
    expect(panel.getByText(/100\.000/)).toBeDefined();
    expect(within(screen.getByRole('list', { name: 'Tiến trình yêu cầu' })).getAllByRole('listitem')).toHaveLength(5);
    expect(screen.getByText('3. Chờ thanh toán')).toBeDefined();
    view.unmount();

    load({ ...testBooking, status: 'Confirmed' });
    renderView();
    await screen.findByRole('button', { name: /Đánh dấu Hoàn thành dịch vụ/i });
    expect(screen.queryByRole('heading', { name: 'Thanh toán trực tuyến' })).toBeNull();
    expect(within(screen.getByRole('list', { name: 'Tiến trình yêu cầu' })).getAllByRole('listitem')).toHaveLength(4);
    expect(screen.getByText(/thanh toán trực tiếp cho đối tác/i)).toBeDefined();
  });

  it('tells the provider the traveler must pay before the deadline when accepting a prepaid request', async () => {
    load({ ...prepaid, status: 'PendingConfirmation', amountDueOnline: 100000 });
    renderView();
    fireEvent.click(await screen.findByRole('button', { name: /Xác nhận tiếp nhận/i }));
    expect(screen.getByText(/phải thanh toán trực tuyến trước hạn/i)).toBeDefined();
  });

  it('shows the payment deadline and replaces the direct-payment notice for a prepaid booking', async () => {
    load(prepaid);
    renderView();
    await screen.findByRole('heading', { name: 'Thanh toán trực tuyến' });
    expect(screen.queryByText(/thanh toán trực tiếp cho đối tác/i)).toBeNull();
    expect(screen.getByText(/vào kênh payOS của bạn/i)).toBeDefined();
    expect(screen.getByText('Hạn thanh toán')).toBeDefined();
  });

  describe('cancelling', () => {
    it.each(['AwaitingPayment', 'Confirmed'])('is offered on a %s booking', async (status) => {
      load({ ...prepaid, status });
      renderView();
      expect(await screen.findByRole('button', { name: 'Hủy yêu cầu này' })).toBeDefined();
    });
    it.each(['PendingConfirmation', 'Completed', 'Cancelled', 'Rejected', 'PaymentExpired'])('is not offered on a %s booking', async (status) => {
      load({ ...testBooking, status });
      renderView();
      await screen.findByText('SR-9');
      expect(screen.queryByRole('button', { name: 'Hủy yêu cầu này' })).toBeNull();
    });
    it('needs a reason, trims it and sends the row version', async () => {
      load(prepaid);
      vi.mocked(ProviderBookingService.cancelBooking).mockResolvedValue({ ...prepaid, status: 'Cancelled' } as never);
      renderView();
      fireEvent.click(await screen.findByRole('button', { name: 'Hủy yêu cầu này' }));
      const dialog = within(screen.getByRole('alertdialog'));
      fireEvent.click(dialog.getByRole('button', { name: 'Xác nhận hủy' }));
      expect((await screen.findAllByRole('alert')).some((node) => /lý do/i.test(node.textContent ?? ''))).toBe(true);
      expect(ProviderBookingService.cancelBooking).not.toHaveBeenCalled();
      const reason = dialog.getByLabelText(/Lý do hủy/i) as HTMLTextAreaElement;
      expect(reason.maxLength).toBe(1000);
      fireEvent.change(reason, { target: { value: '   Phòng đang bảo trì   ' } });
      expect(dialog.getByText(`${'   Phòng đang bảo trì   '.length}/1000`)).toBeDefined();
      fireEvent.click(dialog.getByRole('button', { name: 'Xác nhận hủy' }));
      await waitFor(() => expect(ProviderBookingService.cancelBooking).toHaveBeenCalledWith('9', { reason: 'Phòng đang bảo trì', rowVersion: 'AAAAAAAC=' }));
      await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
      expect(navigation.push).not.toHaveBeenCalled();
    });
    it('warns that a paid booking must be refunded in full', async () => {
      load({ ...prepaid, status: 'Confirmed', paymentStatus: 'Paid', amountPaid: 100000 });
      renderView();
      fireEvent.click(await screen.findByRole('button', { name: 'Hủy yêu cầu này' }));
      expect(within(screen.getByRole('alertdialog')).getByText(/đã thanh toán .*100\.000.*hoàn lại toàn bộ/i)).toBeDefined();
    });
    it('does not warn about a refund when nothing was paid', async () => {
      load(prepaid);
      renderView();
      fireEvent.click(await screen.findByRole('button', { name: 'Hủy yêu cầu này' }));
      expect(within(screen.getByRole('alertdialog')).queryByText(/hoàn lại toàn bộ/i)).toBeNull();
    });
    it('reloads the booking when it changed under the provider', async () => {
      load(prepaid);
      vi.mocked(ProviderBookingService.cancelBooking).mockRejectedValue(new WorkflowError('ServiceProviderRequest.VersionConflict', 409));
      renderView();
      fireEvent.click(await screen.findByRole('button', { name: 'Hủy yêu cầu này' }));
      const dialog = within(screen.getByRole('alertdialog'));
      fireEvent.change(dialog.getByLabelText(/Lý do hủy/i), { target: { value: 'x' } });
      fireEvent.click(dialog.getByRole('button', { name: 'Xác nhận hủy' }));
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
      const heading = await screen.findByRole('heading', { name: 'Hoàn tiền' });
      const panel = within(heading.closest('section')!);
      expect(panel.getByText(/100\.000/)).toBeDefined();
      expect(panel.getByText(/Yêu cầu đã hủy/i)).toBeDefined();
      fireEvent.click(panel.getByRole('button', { name: 'Xác nhận đã hoàn tiền' }));
      expect(await panel.findByRole('alert')).toBeDefined();
      expect(ProviderBookingService.confirmRefund).not.toHaveBeenCalled();
      const input = panel.getByLabelText(/Mã giao dịch chuyển khoản hoàn tiền/i) as HTMLInputElement;
      expect(input.maxLength).toBe(100);
      fireEvent.change(input, { target: { value: '  FT123  ' } });
      fireEvent.click(panel.getByRole('button', { name: 'Xác nhận đã hoàn tiền' }));
      await waitFor(() => expect(ProviderBookingService.confirmRefund).toHaveBeenCalledWith('9', { reference: 'FT123', rowVersion: 'AAAAAAAC=' }));
      expect(await screen.findByText(/Đã hoàn tiền/)).toBeDefined();
      expect(screen.getByText('FT123')).toBeDefined();
      expect(screen.queryByLabelText(/Mã giao dịch chuyển khoản hoàn tiền/i)).toBeNull();
    });
    it('explains and reloads when the refund is already settled with another reference', async () => {
      load(pending);
      vi.mocked(ProviderBookingService.confirmRefund).mockRejectedValue(new WorkflowError('ServiceBooking.RefundNotPending', 409));
      renderView();
      const input = await screen.findByLabelText(/Mã giao dịch chuyển khoản hoàn tiền/i);
      fireEvent.change(input, { target: { value: 'FT9' } });
      fireEvent.click(screen.getByRole('button', { name: 'Xác nhận đã hoàn tiền' }));
      expect(await screen.findByText(/Không có khoản hoàn đang chờ/)).toBeDefined();
      await waitFor(() => expect(ProviderBookingService.getBookingRequestById).toHaveBeenCalledTimes(2));
    });
    it('shows a completed refund read-only with its reference', async () => {
      load({ ...pending, refundStatus: 'Completed', refundReference: 'FT777' });
      renderView();
      expect(await screen.findByText(/Đã hoàn tiền/)).toBeDefined();
      expect(screen.getByText('FT777')).toBeDefined();
      expect(screen.queryByRole('button', { name: 'Xác nhận đã hoàn tiền' })).toBeNull();
    });
    it('shows no refund panel when there is nothing to refund', async () => {
      load(prepaid);
      renderView();
      await screen.findByRole('heading', { name: 'Thanh toán trực tuyến' });
      expect(screen.queryByRole('heading', { name: 'Hoàn tiền' })).toBeNull();
    });
    it('shows who cancelled and why on a cancelled booking', async () => {
      load(pending);
      renderView();
      await screen.findByRole('heading', { name: 'Hoàn tiền' });
      expect(screen.getByText(/Hủy bởi/).textContent).toMatch(/Đối tác/);
      expect(screen.getByText('Bảo trì')).toBeDefined();
    });
  });

  describe('outcome of a prepaid booking', () => {
    it('hides the amount input and records completion without an amount', async () => {
      load({ ...prepaid, status: 'Confirmed', paymentStatus: 'Paid', amountPaid: 100000, estimatedAmount: 100000 });
      vi.mocked(ProviderBookingService.recordOutcome).mockResolvedValue({ ...prepaid, status: 'Completed' } as never);
      renderView();
      fireEvent.click(await screen.findByRole('button', { name: /Đánh dấu Hoàn thành dịch vụ/i }));
      expect(screen.queryByLabelText(/Tổng số tiền thực tế đã thu/i)).toBeNull();
      expect(within(screen.getByRole('alertdialog')).getByText(/giá đã đặt/i)).toBeDefined();
      fireEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Xác nhận hoàn thành' }));
      await waitFor(() => expect(ProviderBookingService.recordOutcome).toHaveBeenCalledTimes(1));
      const payload = vi.mocked(ProviderBookingService.recordOutcome).mock.calls[0][1];
      expect(payload).toEqual({ outcome: 'Completed', rowVersion: 'AAAAAAAC=' });
      expect('actualAmount' in payload).toBe(false);
    });
    it('keeps the amount input for a pay-at-venue booking', async () => {
      load({ ...testBooking, status: 'Confirmed' });
      renderView();
      await screen.findByRole('button', { name: /Đánh dấu Hoàn thành dịch vụ/i });
      expect(screen.getByLabelText(/Tổng số tiền thực tế đã thu/i)).toBeDefined();
    });
  });
});

describe('TM-231 acceptance F2: money received for a booking that could not be confirmed', () => {
  it('says the amount was received and is waiting to be refunded, not "unpaid"', async () => {
    load({ ...prepaid, status: 'Cancelled', cancelledBy: 'System', paymentStatus: 'Unpaid', amountPaid: 5000, refundStatus: 'Pending', refundAmount: 5000 });
    renderView();
    const panel = within((await screen.findByRole('heading', { name: 'Thanh toán trực tuyến' })).closest('section')!);
    expect(panel.getByText('Đã thu · chờ hoàn tiền')).toBeDefined();
    expect(panel.queryByText('Chưa thanh toán')).toBeNull();
  });
});

describe('Provider W104 realtime sync and service-record clarity', () => {
  it('reloads the booking when a realtime refresh arrives and clarifies service-record completion', async () => {
    load({
      ...testBooking,
      id: '9',
      status: 'Confirmed',
      serviceCategory: 'Hotel',
      serviceName: 'Phòng Deluxe Hướng Sông Hàn',
      serviceOption: 'Phòng Deluxe Hướng Sông Hàn',
      quantity: 1,
      useStage: 'Ready',
      noShowAvailableAtUtc: '2099-12-24T05:00:00Z',
    });
    renderView();
    await screen.findByText('Change booking');

    // Does not repeat identical serviceName and serviceOption in the hero subtitle and uses Hotel unit.
    const heroSubtitle = screen.getByText(/1 phòng/).closest('p');
    expect(heroSubtitle?.textContent).toContain('Phòng Deluxe Hướng Sông Hàn · 1 phòng');
    expect(heroSubtitle?.textContent).not.toContain('Phòng Deluxe Hướng Sông Hàn · Phòng Deluxe Hướng Sông Hàn');

    // Clarifies that completion runs through Biên bản dịch vụ when useStage is present.
    expect(screen.getByText(/hoàn tất tự động thông qua quy trình Biên bản dịch vụ/i)).toBeDefined();

    // Realtime notification hint triggers a reload and propagates signal to ServiceOps/ServiceChanges.
    const beforeSignal = screen.getByTestId('provider-changes-signal').textContent;
    await act(async () => {
      notifyServiceBookingRefresh(9, 'notification-realtime');
    });
    await waitFor(() => expect(ProviderBookingService.getBookingRequestById).toHaveBeenCalledTimes(2));
    expect(screen.getByTestId('provider-changes-signal').textContent).not.toBe(beforeSignal);
  });
});
