import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../services/paymentPolicyService', () => ({ PaymentPolicyService: { get: vi.fn(), update: vi.fn() } }));
import { PaymentPolicyPanel } from '../components/services/PaymentPolicyPanel';
import { PaymentPolicyService, type PaymentPolicyInfo } from '../services/paymentPolicyService';
import { WorkflowError } from '../services/workflowClient';

const info = (over: Partial<PaymentPolicyInfo> = {}): PaymentPolicyInfo => ({
  serviceId: 7, paymentPolicy: 'PayAtVenue', depositPercent: null, channelStatus: 'Ready', onlinePaymentAvailable: true, ...over,
});

beforeEach(() => { vi.resetAllMocks(); vi.mocked(PaymentPolicyService.get).mockResolvedValue(info()); });

describe('PaymentPolicyPanel for a restaurant (TM-253 D1)', () => {
  it('offers pay-at-venue only and explains why', async () => {
    render(<PaymentPolicyPanel serviceId={7} category="Restaurant" />);
    expect(await screen.findByRole('radio', { name: /Thanh toán tại chỗ/ })).toBeDefined();
    expect(screen.queryByRole('radio', { name: /Thanh toán trước toàn bộ/ })).toBeNull();
    expect(screen.getByText(/Nhà hàng chỉ nhận thanh toán tại nhà hàng/)).toBeDefined();
  });
});

describe('PaymentPolicyPanel (TM-231 S2)', () => {
  it('loads the policy of the given service and shows both choices with pay-at-venue selected', async () => {
    render(<PaymentPolicyPanel serviceId={7} />);
    const venue = await screen.findByRole('radio', { name: /Thanh toán tại chỗ/ });
    expect(PaymentPolicyService.get).toHaveBeenCalledWith(7);
    expect((venue as HTMLInputElement).checked).toBe(true);
    expect((screen.getByRole('radio', { name: /Thanh toán trước toàn bộ/ }) as HTMLInputElement).disabled).toBe(false);
    expect(screen.queryByText(/%/)).toBeNull();
  });

  it('saves Full with a payload that has no percentage and confirms it', async () => {
    vi.mocked(PaymentPolicyService.update).mockResolvedValue(info({ paymentPolicy: 'Full' }));
    render(<PaymentPolicyPanel serviceId={7} />);
    fireEvent.click(await screen.findByRole('radio', { name: /Thanh toán trước toàn bộ/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Lưu chính sách thanh toán' }));
    await waitFor(() => expect(PaymentPolicyService.update).toHaveBeenCalledWith(7, 'Full'));
    expect(vi.mocked(PaymentPolicyService.update).mock.calls[0]).toHaveLength(2);
    expect(await screen.findByText('Đã lưu chính sách thanh toán.')).toBeDefined();
  });

  it('disables Full while the channel is not ready and points to the payment settings page', async () => {
    vi.mocked(PaymentPolicyService.get).mockResolvedValue(info({ channelStatus: 'PendingVerification', onlinePaymentAvailable: false }));
    render(<PaymentPolicyPanel serviceId={7} />);
    const full = await screen.findByRole('radio', { name: /Thanh toán trước toàn bộ/ });
    expect((full as HTMLInputElement).disabled).toBe(true);
    expect(screen.getByText(/chưa sẵn sàng/i)).toBeDefined();
    expect(screen.getByRole('link', { name: 'Kết nối kênh thanh toán' }).getAttribute('href')).toBe('/provider/payment-settings');
  });

  it('shows the retired deposit policy read-only and only lets the provider switch to one of the two options', async () => {
    vi.mocked(PaymentPolicyService.get).mockResolvedValue(info({ paymentPolicy: 'Deposit', depositPercent: 30 }));
    render(<PaymentPolicyPanel serviceId={7} />);
    expect(await screen.findByText(/Đặt cọc \(đã ngừng\)/)).toBeDefined();
    expect(screen.getByText(/30%/)).toBeDefined();
    expect(screen.getAllByRole('radio')).toHaveLength(2);
    expect((screen.getByRole('button', { name: 'Lưu chính sách thanh toán' }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByRole('radio', { name: /Thanh toán tại chỗ/ }));
    expect((screen.getByRole('button', { name: 'Lưu chính sách thanh toán' }) as HTMLButtonElement).disabled).toBe(false);
  });

  it('shows the backend message when the channel stops being ready and keeps the saved choice', async () => {
    vi.mocked(PaymentPolicyService.update).mockRejectedValue(new WorkflowError('ServiceBooking.ChannelNotReady', 409));
    render(<PaymentPolicyPanel serviceId={7} />);
    fireEvent.click(await screen.findByRole('radio', { name: /Thanh toán trước toàn bộ/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Lưu chính sách thanh toán' }));
    expect((await screen.findByRole('alert')).textContent).toMatch(/Kênh thanh toán chưa sẵn sàng/);
    expect(screen.queryByText('Đã lưu chính sách thanh toán.')).toBeNull();
  });

  it('offers a retry when the policy cannot be loaded and does not show a fake choice', async () => {
    vi.mocked(PaymentPolicyService.get).mockRejectedValueOnce(new WorkflowError()).mockResolvedValueOnce(info());
    render(<PaymentPolicyPanel serviceId={7} />);
    expect(screen.queryByRole('radio')).toBeNull();
    fireEvent.click(await screen.findByRole('button', { name: 'Thử lại' }));
    expect(await screen.findByRole('radio', { name: /Thanh toán tại chỗ/ })).toBeDefined();
  });

  it('reloads when another service is edited', async () => {
    const { rerender } = render(<PaymentPolicyPanel serviceId={7} />);
    await screen.findByRole('radio', { name: /Thanh toán tại chỗ/ });
    rerender(<PaymentPolicyPanel serviceId={8} />);
    await waitFor(() => expect(PaymentPolicyService.get).toHaveBeenCalledWith(8));
  });
});
