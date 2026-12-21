import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
vi.mock('./paymentChannelService', () => ({ getChannel: vi.fn(), submitChannel: vi.fn(), verifyChannel: vi.fn() }));
import { getChannel, submitChannel, verifyChannel } from './paymentChannelService';
import { PaymentSettingsScreen } from './PaymentSettingsScreen';
const disconnected = { status: 'NotConnected', allowedActions: ['submit_credentials'] };
beforeEach(() => { vi.resetAllMocks(); vi.mocked(getChannel).mockResolvedValue(disconnected as never); });
describe('operator payOS onboarding', () => {
  it('submits six fields, clears secrets, then verifies separately without pretending Ready', async () => {
    vi.mocked(submitChannel).mockResolvedValue({ status: 'PendingVerification', allowedActions: ['submit_credentials', 'verify'] } as never);
    vi.mocked(verifyChannel).mockResolvedValue({ status: 'PendingVerification', allowedActions: ['submit_credentials', 'verify'] } as never);
    render(<PaymentSettingsScreen />);
    await screen.findByLabelText('Client ID');
    for (const [label, value] of [['Client ID', 'client'], ['API Key', 'api-secret'], ['Checksum Key', 'checksum-secret'], ['Số tài khoản nhận', '123456'], ['Tên chủ tài khoản', 'TO COMPANY'], ['Mã ngân hàng', '970422']]) fireEvent.change(screen.getByLabelText(label), { target: { value } });
    fireEvent.click(screen.getByRole('button', { name: 'Lưu thông tin kết nối' }));
    await waitFor(() => expect(submitChannel).toHaveBeenCalledTimes(1));
    expect((screen.getByLabelText('API Key') as HTMLInputElement).value).toBe('');
    expect((screen.getByLabelText('Checksum Key') as HTMLInputElement).value).toBe('');
    fireEvent.click(screen.getByRole('button', { name: 'Kiểm tra kết nối' }));
    await waitFor(() => expect(verifyChannel).toHaveBeenCalledTimes(1));
    expect(screen.queryByText('Sẵn sàng nhận thanh toán')).toBeNull();
  });
  it('honors allowedActions and offers retry instead of fake status on read failure', async () => {
    vi.mocked(getChannel).mockRejectedValueOnce(new Error('Chưa thể tải kênh.')).mockResolvedValueOnce({ status: 'Disabled', allowedActions: [] } as never);
    render(<PaymentSettingsScreen />); fireEvent.click(await screen.findByRole('button', { name: 'Thử lại' }));
    await screen.findByText('Đã vô hiệu hóa');
    expect(screen.queryByRole('button', { name: 'Lưu thông tin kết nối' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Kiểm tra kết nối' })).toBeNull();
  });
});

describe('provider payOS onboarding (TM-231 W4)', () => {
  it('reads, saves and verifies through the provider routes', async () => {
    vi.mocked(submitChannel).mockResolvedValue({ status: 'PendingVerification', allowedActions: ['submit_credentials', 'verify'] } as never);
    vi.mocked(verifyChannel).mockResolvedValue({ status: 'PendingVerification', allowedActions: ['submit_credentials', 'verify'] } as never);
    render(<PaymentSettingsScreen actor="provider" />);
    await screen.findByLabelText('Client ID');
    expect(getChannel).toHaveBeenCalledWith(expect.any(AbortSignal), 'provider');
    for (const [label, value] of [['Client ID', 'client'], ['API Key', 'api-secret'], ['Checksum Key', 'checksum-secret'], ['Số tài khoản nhận', '123456'], ['Tên chủ tài khoản', 'HOTEL CO'], ['Mã ngân hàng', '970422']]) fireEvent.change(screen.getByLabelText(label), { target: { value } });
    fireEvent.click(screen.getByRole('button', { name: 'Lưu thông tin kết nối' }));
    await waitFor(() => expect(submitChannel).toHaveBeenCalledWith(expect.objectContaining({ clientId: 'client', apiKey: 'api-secret' }), 'provider'));
    expect((screen.getByLabelText('API Key') as HTMLInputElement).value).toBe('');
    fireEvent.click(screen.getByRole('button', { name: 'Kiểm tra kết nối' }));
    await waitFor(() => expect(verifyChannel).toHaveBeenCalledWith('provider'));
    expect(screen.queryByText('Sẵn sàng nhận thanh toán')).toBeNull();
  });

  it('explains payment for services and how to create the payOS channel, without tour wording', async () => {
    render(<PaymentSettingsScreen actor="provider" />);
    await screen.findByLabelText('Client ID');
    expect(screen.getByText(/khách thanh toán trước cho dịch vụ/i)).toBeDefined();
    expect(screen.queryByText(/tour/i)).toBeNull();
    const guide = screen.getByText('Cách tạo kênh payOS');
    expect(guide.closest('details')).not.toBeNull();
    for (const step of [/Đăng ký tài khoản payOS/, /Client ID, API Key, Checksum Key/, /Kiểm tra kết nối/, /TripMate duyệt/]) expect(screen.getAllByText(step).length).toBeGreaterThan(0);
  });

  it('keeps the operator screen on the operator routes and tour wording with channel guide', async () => {
    render(<PaymentSettingsScreen />);
    await screen.findByLabelText('Client ID');
    expect(getChannel).toHaveBeenCalledWith(expect.any(AbortSignal), 'operator');
    expect(screen.getByText(/gửi tour xét duyệt/i)).toBeDefined();
    const guide = screen.getByText('Cách tạo kênh payOS');
    expect(guide.closest('details')).not.toBeNull();
    expect(screen.getByText(/gửi gói tour xét duyệt và nhận tiền đặt tour/i)).toBeDefined();
  });
});

describe('provider payOS copy after the deposit policy was retired (TM-231 acceptance)', () => {
  it('offers only full prepayment, never a deposit, in the provider introduction', async () => {
    render(<PaymentSettingsScreen actor="provider" />);
    await screen.findByLabelText('Client ID');
    expect(screen.getAllByText(/thanh toán trước/).length).toBeGreaterThan(0);
    expect(screen.queryByText(/đặt cọc/i)).toBeNull();
  });
});
