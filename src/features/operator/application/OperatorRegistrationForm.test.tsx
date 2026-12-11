import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { OperatorRegistrationForm } from './OperatorRegistrationForm';
import { OperatorRegistrationError } from './registerOperator';

const auth = vi.hoisted(() => ({
  createUserWithEmailAndPassword: vi.fn(), sendEmailVerification: vi.fn(),
  user: { getIdToken: vi.fn(), delete: vi.fn() },
}));
const api = vi.hoisted(() => ({ registerOperator: vi.fn() }));
vi.mock('firebase/auth', () => ({
  createUserWithEmailAndPassword: auth.createUserWithEmailAndPassword,
  sendEmailVerification: auth.sendEmailVerification,
}));
vi.mock('@/lib/firebase', () => ({ getFirebaseAuth: () => ({}) }));
vi.mock('./registerOperator', async (original) => ({
  ...(await original<typeof import('./registerOperator')>()), registerOperator: api.registerOperator,
}));

function complete() {
  fireEvent.change(screen.getByRole('textbox', { name: 'Địa chỉ Email' }), { target: { value: 'operator@example.com' } });
  fireEvent.change(screen.getByLabelText('Mật khẩu'), { target: { value: 'Password1!' } });
  fireEvent.change(screen.getByLabelText('Xác nhận mật khẩu'), { target: { value: 'Password1!' } });
  fireEvent.change(screen.getByRole('textbox', { name: 'Tên doanh nghiệp' }), { target: { value: 'Travel Co' } });
  fireEvent.change(screen.getByRole('textbox', { name: 'Số giấy phép kinh doanh' }), { target: { value: '79-0123/2026/TCDL-GPLHQT' } });
  fireEvent.change(screen.getByRole('textbox', { name: 'Mã số thuế' }), { target: { value: '0101234567' } });
  fireEvent.change(screen.getByRole('textbox', { name: 'Người liên hệ' }), { target: { value: 'Operator Name' } });
  fireEvent.change(screen.getByLabelText(/Giấy phép kinh doanh \(bắt buộc/), {
    target: { files: [new File(['%PDF-1'], 'licence.pdf', { type: 'application/pdf' })] },
  });
  fireEvent.click(screen.getByRole('checkbox'));
}

describe('OperatorRegistrationForm', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    auth.user.getIdToken.mockResolvedValue('token');
    auth.user.delete.mockResolvedValue(undefined);
    auth.createUserWithEmailAndPassword.mockResolvedValue({ user: auth.user });
    auth.sendEmailVerification.mockResolvedValue(undefined);
    api.registerOperator.mockResolvedValue({ userId: 42, applicationStatus: 'PendingApproval', messageCode: 'MSG08' });
  });

  it('links existing applicants to email verification without submitting a new application', () => {
    render(<OperatorRegistrationForm />);
    const link = screen.getByRole('link', { name: 'Tiếp tục xác minh email' });
    expect(link.getAttribute('href')).toBe('/verify-account?flow=operator');
    expect(api.registerOperator).not.toHaveBeenCalled();
  });

  it('blocks invalid files before creating a Firebase account', () => {
    render(<OperatorRegistrationForm />);
    complete();
    fireEvent.change(screen.getByLabelText(/Giấy phép kinh doanh \(bắt buộc/), {
      target: { files: [new File(['bad'], 'bad.txt', { type: 'text/plain' })] },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Gửi hồ sơ' }));
    expect(screen.getByText('Loại tệp không được hỗ trợ hoặc tệp vượt quá dung lượng cho phép.')).toBeDefined();
    expect(auth.createUserWithEmailAndPassword).not.toHaveBeenCalled();
  });

  it('accepts a valid extension when the browser leaves the file MIME empty', async () => {
    render(<OperatorRegistrationForm />);
    complete();
    fireEvent.change(screen.getByLabelText(/Giấy phép kinh doanh \(bắt buộc/), {
      target: { files: [new File(['%PDF-1'], 'licence.PDF')] },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Gửi hồ sơ' }));
    await screen.findByText('Hồ sơ của bạn đang được xem xét.');
    expect(api.registerOperator).toHaveBeenCalledWith(expect.objectContaining({
      businessLicenseDocument: expect.objectContaining({ name: 'licence.PDF', type: '' }),
    }));
  });

  it('registers before emailing and does not auto-login', async () => {
    render(<OperatorRegistrationForm />);
    complete();
    fireEvent.click(screen.getByRole('button', { name: 'Gửi hồ sơ' }));
    await screen.findByText('Hồ sơ của bạn đang được xem xét.');
    expect(api.registerOperator).toHaveBeenCalledWith(expect.objectContaining({
      firebaseIdToken: 'token', email: 'operator@example.com', businessLicenseNo: '79-0123/2026/TCDL-GPLHQT',
      businessAddress: '', contactPhone: '',
    }));
    expect(auth.sendEmailVerification).toHaveBeenCalledWith(auth.user, expect.objectContaining({
      url: expect.stringContaining('/verify-email?flow=operator&step=continue'),
    }));
    expect(api.registerOperator.mock.invocationCallOrder[0]).toBeLessThan(auth.sendEmailVerification.mock.invocationCallOrder[0]);
  });

  it('blocks invalid tax code and travel licence before creating a Firebase identity', () => {
    render(<OperatorRegistrationForm />);
    complete();
    fireEvent.change(screen.getByRole('textbox', { name: 'Mã số thuế' }), { target: { value: 'TAX-1' } });
    fireEvent.change(screen.getByRole('textbox', { name: 'Số giấy phép kinh doanh' }), { target: { value: 'LIC-1' } });
    fireEvent.click(screen.getByRole('button', { name: 'Gửi hồ sơ' }));
    expect(screen.getByText(/Mã số thuế gồm 10 chữ số/)).toBeDefined();
    expect(screen.getByText(/Số giấy phép lữ hành phải theo mẫu/)).toBeDefined();
    expect(auth.createUserWithEmailAndPassword).not.toHaveBeenCalled();
  });

  it('accepts a branch tax code with a domestic travel licence', async () => {
    render(<OperatorRegistrationForm />);
    complete();
    fireEvent.change(screen.getByRole('textbox', { name: 'Mã số thuế' }), { target: { value: '0315678901-001' } });
    fireEvent.change(screen.getByRole('textbox', { name: 'Số giấy phép kinh doanh' }), { target: { value: '01-0456/2025/SDL-GPLHND' } });
    fireEvent.click(screen.getByRole('button', { name: 'Gửi hồ sơ' }));
    await screen.findByText('Hồ sơ của bạn đang được xem xét.');
    expect(api.registerOperator).toHaveBeenCalledWith(expect.objectContaining({
      taxCode: '0315678901-001', businessLicenseNo: '01-0456/2025/SDL-GPLHND',
    }));
  });

  it('deletes a new Firebase identity after a confirmed backend rejection', async () => {
    api.registerOperator.mockRejectedValue(new OperatorRegistrationError(409, 'MSG159', {}));
    render(<OperatorRegistrationForm />);
    complete();
    fireEvent.click(screen.getByRole('button', { name: 'Gửi hồ sơ' }));
    expect(await screen.findByText('Số giấy phép kinh doanh hoặc mã số thuế này đã được đăng ký.')).toBeDefined();
    await waitFor(() => expect(auth.user.delete).toHaveBeenCalledOnce());
  });

  it('retains the Firebase identity when the backend rejects its token', async () => {
    api.registerOperator.mockRejectedValue(new OperatorRegistrationError(401, 'AUTH_TOKEN_INVALID', {}));
    render(<OperatorRegistrationForm />);
    complete();
    fireEvent.click(screen.getByRole('button', { name: 'Gửi hồ sơ' }));
    expect(await screen.findByText('Phiên đăng ký đã hết hạn. Vui lòng đăng nhập bằng đúng email đó rồi thử lại.')).toBeDefined();
    expect(auth.user.delete).not.toHaveBeenCalled();
  });

  it('keeps and reuses Firebase identity after an ambiguous response', async () => {
    api.registerOperator.mockRejectedValueOnce(new TypeError('network')).mockResolvedValueOnce({
      userId: 42, applicationStatus: 'PendingApproval', messageCode: 'MSG08',
    });
    render(<OperatorRegistrationForm />);
    complete();
    fireEvent.click(screen.getByRole('button', { name: 'Gửi hồ sơ' }));
    await screen.findByText('TripMate tạm thời chưa xử lý được yêu cầu. Vui lòng kiểm tra kết nối rồi thử lại.');
    expect(auth.user.delete).not.toHaveBeenCalled();
    expect((screen.getByRole('textbox', { name: 'Tên doanh nghiệp' }) as HTMLInputElement).disabled).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Gửi hồ sơ' }));
    await screen.findByText('Hồ sơ của bạn đang được xem xét.');
    expect(auth.createUserWithEmailAndPassword).toHaveBeenCalledOnce();
    expect(api.registerOperator).toHaveBeenCalledTimes(2);
  });

  it('keeps the committed application if verification email delivery fails', async () => {
    auth.sendEmailVerification.mockRejectedValue(new Error('mail unavailable'));
    render(<OperatorRegistrationForm />);
    complete();
    fireEvent.click(screen.getByRole('button', { name: 'Gửi hồ sơ' }));
    expect(await screen.findByText('Hồ sơ của bạn đang được xem xét.')).toBeDefined();
    expect(await screen.findByText(/Hồ sơ đã được lưu nhưng chưa gửi được email xác minh/)).toBeDefined();
    expect(api.registerOperator).toHaveBeenCalledOnce();
    expect(auth.user.delete).not.toHaveBeenCalled();
  });
});
