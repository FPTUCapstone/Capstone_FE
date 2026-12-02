import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { PasswordRecoveryFlow } from './PasswordRecoveryFlow';

const mocks = vi.hoisted(() => ({
  requestWebPasswordReset: vi.fn(),
  confirmWebPasswordReset: vi.fn(),
  push: vi.fn(),
}));

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: mocks.push }) }));
vi.mock('@/features/auth/recovery/webRecovery', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/features/auth/recovery/webRecovery')>()),
  requestWebPasswordReset: mocks.requestWebPasswordReset,
  confirmWebPasswordReset: mocks.confirmWebPasswordReset,
}));

const REQUEST_SUCCESS = { message: 'If an account exists for this email, reset instructions have been sent.' };
const CONFIRM_SUCCESS = { message: 'Your password has been reset. You can now sign in with your new password.' };

function fillEmail(value: string) {
  fireEvent.change(screen.getByLabelText('Địa chỉ email'), { target: { value } });
}

function advanceToResetForm(email = 'user@example.com', { admin = false } = {}) {
  mocks.requestWebPasswordReset.mockResolvedValue(REQUEST_SUCCESS);
  render(<PasswordRecoveryFlow {...(admin ? { admin: true } : {})} />);
  fillEmail(email);
  fireEvent.click(screen.getByRole('button', { name: /gửi mã đặt lại/i }));
  return waitFor(() => screen.getByLabelText('Mã đặt lại'));
}

function fillResetForm({ code = '012345', password = 'NewPassword1!', confirmPassword = password }: { code?: string; password?: string; confirmPassword?: string } = {}) {
  fireEvent.change(screen.getByLabelText('Mã đặt lại'), { target: { value: code } });
  fireEvent.change(screen.getByLabelText(/^Mật khẩu mới/), { target: { value: password } });
  fireEvent.change(screen.getByLabelText('Xác nhận mật khẩu mới'), { target: { value: confirmPassword } });
}

beforeEach(() => {
  vi.clearAllMocks();
  window.sessionStorage.clear();
});

describe('PasswordRecoveryFlow request step', () => {
  it('begins at the email step for the public flow', () => {
    render(<PasswordRecoveryFlow />);
    expect(screen.getByLabelText('Địa chỉ email')).toBeDefined();
    expect(screen.queryByLabelText('Mã đặt lại')).toBeNull();
  });

  it('uses the branded recovery-card controls for the public email step', () => {
    render(<PasswordRecoveryFlow />);
    expect(screen.getByText('arrow_back')).toBeDefined();
    expect(screen.getByRole('button', { name: /gửi mã đặt lại/i }).className).toContain('bg-brand-teal');
  });

  it('begins at the email step for the admin self-service flow', () => {
    render(<PasswordRecoveryFlow admin />);
    expect(screen.getByLabelText('Địa chỉ email')).toBeDefined();
    expect(screen.getByRole('button', { name: /gửi mã đặt lại/i })).toBeDefined();
  });

  it('blocks an empty email without calling the API', async () => {
    render(<PasswordRecoveryFlow />);
    fireEvent.click(screen.getByRole('button', { name: /gửi mã đặt lại/i }));
    expect(await screen.findByText('Vui lòng nhập email.')).toBeDefined();
    expect(mocks.requestWebPasswordReset).not.toHaveBeenCalled();
  });

  it('blocks an invalid email without calling the API', async () => {
    render(<PasswordRecoveryFlow />);
    fillEmail('not-an-email');
    fireEvent.click(screen.getByRole('button', { name: /gửi mã đặt lại/i }));
    expect(await screen.findByText('Email không đúng định dạng. Vui lòng nhập email hợp lệ.')).toBeDefined();
    expect(mocks.requestWebPasswordReset).not.toHaveBeenCalled();
  });

  it('requests a reset OTP with the normalized email and advances to the reset form', async () => {
    mocks.requestWebPasswordReset.mockResolvedValue(REQUEST_SUCCESS);
    render(<PasswordRecoveryFlow />);
    fillEmail('  User@Example.COM ');
    fireEvent.click(screen.getByRole('button', { name: /gửi mã đặt lại/i }));

    await waitFor(() =>
      expect(mocks.requestWebPasswordReset).toHaveBeenCalledWith('user@example.com'),
    );
    expect(await screen.findByLabelText('Mã đặt lại')).toBeDefined();
  });

  it('shows generic success UX that never claims an account exists', async () => {
    await advanceToResetForm();
    const info = await screen.findByText(/mã đặt lại gồm 6 chữ số đã được gửi/i);
    expect(info.textContent).not.toMatch(/account exists for user@example\.com|no account|registered/i);
  });

  it('prevents double submission while a request is in flight', async () => {
    let resolveRequest: (value: typeof REQUEST_SUCCESS) => void = () => {};
    mocks.requestWebPasswordReset.mockImplementation(
      () => new Promise<typeof REQUEST_SUCCESS>((resolve) => { resolveRequest = resolve; }),
    );
    render(<PasswordRecoveryFlow />);
    fillEmail('user@example.com');
    const send = screen.getByRole('button', { name: /gửi mã đặt lại/i });
    fireEvent.click(send);
    fireEvent.click(send);

    resolveRequest(REQUEST_SUCCESS);
    await waitFor(() => expect(mocks.requestWebPasswordReset).toHaveBeenCalledTimes(1));
  });

  it('releases the loading state and allows explicit retry after a request failure', async () => {
    mocks.requestWebPasswordReset.mockRejectedValueOnce({ status: 500, code: 'MSG127' });
    mocks.requestWebPasswordReset.mockResolvedValueOnce(REQUEST_SUCCESS);
    render(<PasswordRecoveryFlow />);
    fillEmail('user@example.com');
    fireEvent.click(screen.getByRole('button', { name: /gửi mã đặt lại/i }));

    expect(await screen.findByText('Đã xảy ra lỗi. Vui lòng thử lại sau.')).toBeDefined();
    expect(screen.getByLabelText('Địa chỉ email')).toBeDefined();

    fireEvent.click(screen.getByRole('button', { name: /gửi mã đặt lại/i }));
    await waitFor(() => expect(screen.getByLabelText('Mã đặt lại')).toBeDefined());
    expect(mocks.requestWebPasswordReset).toHaveBeenCalledTimes(2);
  });
});

describe('PasswordRecoveryFlow reset form', () => {
  it('renders the OTP, Mật khẩu mới and Confirm Password fields', async () => {
    await advanceToResetForm();
    expect(screen.getByLabelText('Mã đặt lại')).toBeDefined();
    expect(screen.getByLabelText(/^Mật khẩu mới/)).toBeDefined();
    expect(screen.getByLabelText('Xác nhận mật khẩu mới')).toBeDefined();
    expect(screen.getByLabelText('Mã đặt lại').getAttribute('type')).toBe('text');
    expect(screen.getByLabelText('Mã đặt lại').getAttribute('maxlength')).toBe('6');
  });

  it('accepts a leading-zero OTP and passes it through verbatim', async () => {
    mocks.confirmWebPasswordReset.mockResolvedValue(CONFIRM_SUCCESS);
    await advanceToResetForm();
    fillResetForm({ code: '012345' });
    fireEvent.click(screen.getByRole('button', { name: /^đặt lại mật khẩu$/i }));

    await waitFor(() =>
      expect(mocks.confirmWebPasswordReset).toHaveBeenCalledWith({
        email: 'user@example.com',
        code: '012345',
        newPassword: 'NewPassword1!',
      }),
    );
  });

  it.each([
    ['12345', 'fewer than 6 digits'],
    ['1234567', 'more than 6 digits'],
    ['12a456', 'letters'],
    ['１２３４５６', 'non-ASCII digits'],
  ])('rejects %s (%s) without calling the API', async (code) => {
    await advanceToResetForm();
    fillResetForm({ code });
    fireEvent.click(screen.getByRole('button', { name: /^đặt lại mật khẩu$/i }));

    expect(await screen.findByText('Mã đặt lại phải gồm đúng 6 chữ số.')).toBeDefined();
    expect(mocks.confirmWebPasswordReset).not.toHaveBeenCalled();
  });

  it('rejects a policy-invalid password using the shared canonical policy', async () => {
    await advanceToResetForm();
    fillResetForm({ password: 'weakpass', confirmPassword: 'weakpass' });
    fireEvent.click(screen.getByRole('button', { name: /^đặt lại mật khẩu$/i }));

    expect(
      await screen.findByText('Mật khẩu phải có chữ hoa, chữ số và ký tự đặc biệt.'),
    ).toBeDefined();
    expect(mocks.confirmWebPasswordReset).not.toHaveBeenCalled();
  });

  it('rejects a confirm-password mismatch', async () => {
    await advanceToResetForm();
    fillResetForm({ confirmPassword: 'OtherPassword1!' });
    fireEvent.click(screen.getByRole('button', { name: /^đặt lại mật khẩu$/i }));

    expect(await screen.findByText('Mật khẩu không khớp. Vui lòng nhập lại.')).toBeDefined();
    expect(mocks.confirmWebPasswordReset).not.toHaveBeenCalled();
  });

  it('shows safe MSG14 feedback, stays on the reset form and preserves entered values', async () => {
    mocks.confirmWebPasswordReset.mockRejectedValue({ code: 'MSG14', status: 400 });
    await advanceToResetForm('user@example.com');
    fillResetForm({ code: '999999' });
    fireEvent.click(screen.getByRole('button', { name: /^đặt lại mật khẩu$/i }));

    expect(await screen.findByText(
      'Mã xác minh không đúng hoặc đã hết hạn. Vui lòng thử lại hoặc yêu cầu mã mới.',
    )).toBeDefined();
    expect(screen.getByLabelText('Mã đặt lại')).toBeDefined();
    expect((screen.getByLabelText('Mã đặt lại') as HTMLInputElement).value).toBe('999999');
    expect((screen.getByLabelText(/^Mật khẩu mới/) as HTMLInputElement).value).toBe('NewPassword1!');
  });

  it('maps MSG127 to generic system feedback without leaking Backend text', async () => {
    mocks.confirmWebPasswordReset.mockRejectedValue({
      code: 'MSG127', status: 500, message: 'internal SQL detail',
    });
    await advanceToResetForm();
    fillResetForm();
    fireEvent.click(screen.getByRole('button', { name: /^đặt lại mật khẩu$/i }));

    expect(await screen.findByText('Đã xảy ra lỗi. Vui lòng thử lại sau.')).toBeDefined();
    expect(screen.queryByText(/internal SQL detail/i)).toBeNull();
  });

  it('prevents duplicate confirm submissions', async () => {
    let resolveConfirm: (value: typeof CONFIRM_SUCCESS) => void = () => {};
    mocks.confirmWebPasswordReset.mockImplementation(
      () => new Promise<typeof CONFIRM_SUCCESS>((resolve) => { resolveConfirm = resolve; }),
    );
    await advanceToResetForm();
    fillResetForm();
    const submit = screen.getByRole('button', { name: /^đặt lại mật khẩu$/i });
    fireEvent.click(submit);
    fireEvent.click(submit);

    resolveConfirm(CONFIRM_SUCCESS);
    await waitFor(() => expect(mocks.confirmWebPasswordReset).toHaveBeenCalledTimes(1));
  });
});

describe('PasswordRecoveryFlow success and navigation', () => {
  it('renders success feedback and links to public Sign In without auto-authenticating', async () => {
    mocks.confirmWebPasswordReset.mockResolvedValue(CONFIRM_SUCCESS);
    await advanceToResetForm();
    fillResetForm();
    fireEvent.click(screen.getByRole('button', { name: /^đặt lại mật khẩu$/i }));

    const success = await screen.findByText(/mật khẩu đã được đặt lại thành công/i);
    expect(success).toBeDefined();
    expect(screen.getAllByText('check_circle').some((icon) => icon.className.includes('text-[36px]'))).toBe(true);
    expect(mocks.push).not.toHaveBeenCalled();

    const signInCta = screen.getByRole('link', { name: /^đăng nhập$/i });
    expect(signInCta.getAttribute('href')).toBe('/sign-in');
  });

  it('links the admin self-service flow back to Admin Login', async () => {
    mocks.confirmWebPasswordReset.mockResolvedValue(CONFIRM_SUCCESS);
    await advanceToResetForm('admin@tripmate.com', { admin: true });
    fillResetForm();
    fireEvent.click(screen.getByRole('button', { name: /^đặt lại mật khẩu$/i }));

    await screen.findByText(/mật khẩu đã được đặt lại thành công/i);
    const adminCta = screen.getByRole('link', { name: /quay lại đăng nhập quản trị/i });
    expect(adminCta.getAttribute('href')).toBe('/admin/login');
  });

  it('returns a fresh mount to the email step (no persisted recovery context)', async () => {
    mocks.confirmWebPasswordReset.mockResolvedValue(CONFIRM_SUCCESS);
    const { unmount } = render(<PasswordRecoveryFlow />);
    fillEmail('user@example.com');
    fireEvent.click(screen.getByRole('button', { name: /gửi mã đặt lại/i }));
    await screen.findByLabelText('Mã đặt lại');
    fillResetForm();
    fireEvent.click(screen.getByRole('button', { name: /^đặt lại mật khẩu$/i }));
    await screen.findByText(/mật khẩu đã được đặt lại thành công/i);

    unmount();
    render(<PasswordRecoveryFlow />);
    expect(screen.getByLabelText('Địa chỉ email')).toBeDefined();
    expect(screen.queryByLabelText('Mã đặt lại')).toBeNull();
  });

  it('makes prior recovery state unusable after success', async () => {
    mocks.confirmWebPasswordReset.mockResolvedValue(CONFIRM_SUCCESS);
    await advanceToResetForm();
    fillResetForm();
    fireEvent.click(screen.getByRole('button', { name: /^đặt lại mật khẩu$/i }));

    await screen.findByText(/mật khẩu đã được đặt lại thành công/i);
    expect(screen.queryByLabelText('Mã đặt lại')).toBeNull();
    expect(screen.queryByLabelText(/^Mật khẩu mới/)).toBeNull();
  });

  it('keeps the OTP and password out of URL state during the flow', async () => {
    mocks.confirmWebPasswordReset.mockResolvedValue(CONFIRM_SUCCESS);
    await advanceToResetForm();
    fillResetForm();
    fireEvent.click(screen.getByRole('button', { name: /^đặt lại mật khẩu$/i }));
    await screen.findByText(/mật khẩu đã được đặt lại thành công/i);

    expect(window.location.search).toBe('');
    expect(mocks.push).not.toHaveBeenCalled();
  });
});

describe('PasswordRecoveryFlow resend cooldown and runtime errors', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  async function advanceToResetFormWithFakeTimers(email = 'user@example.com') {
    mocks.requestWebPasswordReset.mockResolvedValue(REQUEST_SUCCESS);
    render(<PasswordRecoveryFlow />);
    fillEmail(email);
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /gửi mã đặt lại/i }));
    });
    return screen.getByLabelText('Mã đặt lại');
  }

  async function expireCooldown() {
    await act(async () => {
      vi.advanceTimersByTime(60_000);
    });
  }

  it('starts a 60-second cooldown after the initial request, counts down, then re-enables resend', async () => {
    vi.useFakeTimers();
    await advanceToResetFormWithFakeTimers();

    const resend = () => screen.getByRole('button', { name: /gửi lại mã/i });
    expect(resend().parentElement?.className).toContain(
      'sm:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]',
    );
    expect(resend().className).toContain('w-full');
    expect(resend().className).toContain('min-w-0');
    expect((resend() as HTMLButtonElement).disabled).toBe(true);
    expect(resend().textContent).toContain('(60s)');
    expect(screen.getByText('Gửi lại mã (60s)').className).toContain('whitespace-nowrap');
    expect(screen.getByText('Gửi lại mã (60s)').className).toContain('tabular-nums');

    await act(async () => {
      vi.advanceTimersByTime(30_000);
    });
    expect((resend() as HTMLButtonElement).disabled).toBe(true);
    expect(resend().textContent).toContain('(30s)');

    await expireCooldown();
    expect((resend() as HTMLButtonElement).disabled).toBe(false);
    expect(resend().textContent).not.toContain('s)');
    expect(mocks.requestWebPasswordReset).toHaveBeenCalledTimes(1);
  });

  it('resends to the retained email once and shows delivery-neutral feedback', async () => {
    vi.useFakeTimers();
    await advanceToResetFormWithFakeTimers('user@example.com');
    await expireCooldown();

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /gửi lại mã/i }));
      fireEvent.click(screen.getByRole('button', { name: /gửi lại mã/i }));
    });

    // Same request endpoint, same retained (normalized) email.
    expect(mocks.requestWebPasswordReset).toHaveBeenCalledTimes(2);
    expect(mocks.requestWebPasswordReset).toHaveBeenLastCalledWith('user@example.com');

    const resend = screen.getByRole('button', { name: /gửi lại mã/i });
    expect((resend as HTMLButtonElement).disabled).toBe(true);
    expect(resend.textContent).toContain('(60s)');

    const notice = screen.getByText(/nếu email này có tài khoản, vui lòng kiểm tra hộp thư/i);
    expect(notice.textContent).toContain('Mã trước đó có thể không còn hiệu lực.');
    expect(notice.textContent).not.toMatch(
      /has been sent|new code was sent|previous code is no longer valid/i,
    );
  });

  it('handles a 429 resend with safe rate-limit feedback and keeps the cooldown running', async () => {
    vi.useFakeTimers();
    await advanceToResetFormWithFakeTimers();
    await expireCooldown();

    mocks.requestWebPasswordReset.mockRejectedValueOnce({ status: 429 });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /gửi lại mã/i }));
    });

    expect(screen.getByText('Bạn đã thử quá nhiều lần. Vui lòng chờ rồi thử lại.')).toBeDefined();
    const resend = screen.getByRole('button', { name: /gửi lại mã/i });
    expect((resend as HTMLButtonElement).disabled).toBe(true);
    expect(resend.textContent).toContain('(60s)');
  });

  it('keeps MSG14 users on the reset form with retry and resend available', async () => {
    vi.useFakeTimers();
    await advanceToResetFormWithFakeTimers();
    await expireCooldown();

    mocks.confirmWebPasswordReset.mockRejectedValue({ code: 'MSG14', status: 400 });
    fillResetForm({ code: '999999' });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /^đặt lại mật khẩu$/i }));
    });

    expect(screen.getByText(
      'Mã xác minh không đúng hoặc đã hết hạn. Vui lòng thử lại hoặc yêu cầu mã mới.',
    )).toBeDefined();
    expect(screen.getByLabelText('Mã đặt lại')).toBeDefined();
    expect((screen.getByRole('button', { name: /gửi lại mã/i }) as HTMLButtonElement).disabled).toBe(false);
    expect((screen.getByRole('button', { name: /^đặt lại mật khẩu$/i }) as HTMLButtonElement).disabled).toBe(false);
  });

  it('releases loading on network failure and allows explicit retry without automatic reattempts', async () => {
    vi.useFakeTimers();
    await advanceToResetFormWithFakeTimers();
    await expireCooldown();

    mocks.confirmWebPasswordReset.mockRejectedValue(new TypeError('Failed to fetch'));
    fillResetForm();
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /^đặt lại mật khẩu$/i }));
    });

    expect(screen.getByText('Không thể kết nối tới TripMate. Vui lòng kiểm tra kết nối và thử lại.')).toBeDefined();
    expect((screen.getByRole('button', { name: /^đặt lại mật khẩu$/i }) as HTMLButtonElement).disabled).toBe(false);

    await act(async () => {
      vi.advanceTimersByTime(180_000);
    });
    expect(mocks.confirmWebPasswordReset).toHaveBeenCalledTimes(1);
  });
});

describe('PasswordRecoveryFlow Backend-invalidated reset state', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('treats exhausted wrong-attempt invalidation as the same safe MSG14 path and allows a new OTP', async () => {
    vi.useFakeTimers();
    mocks.requestWebPasswordReset.mockResolvedValue(REQUEST_SUCCESS);
    render(<PasswordRecoveryFlow />);
    fillEmail('user@example.com');
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /gửi mã đặt lại/i }));
    });
    screen.getByLabelText('Mã đặt lại');
    await act(async () => {
      vi.advanceTimersByTime(60_000);
    });

    // The Backend has invalidated the reset state after five wrong codes; it
    // answers with the same MSG14 shape. The FE shows the same safe feedback
    // and keeps retry/resend available so a new OTP can be requested.
    mocks.confirmWebPasswordReset.mockRejectedValue({ code: 'MSG14', status: 400 });
    fillResetForm({ code: '000000' });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /^đặt lại mật khẩu$/i }));
    });

    expect(screen.getByText(
      'Mã xác minh không đúng hoặc đã hết hạn. Vui lòng thử lại hoặc yêu cầu mã mới.',
    )).toBeDefined();
    expect(screen.getByLabelText('Mã đặt lại')).toBeDefined();
    expect((screen.getByRole('button', { name: /gửi lại mã/i }) as HTMLButtonElement).disabled).toBe(false);
    expect(screen.getByRole('button', { name: /gửi lại mã/i }).textContent).not.toMatch(/attempt/i);
  });
});


describe('PasswordRecoveryFlow redesigned UX affordances', () => {
  it('renders 6 OTP visual slots reflecting entered digits including leading zero', async () => {
    const { container } = render(<PasswordRecoveryFlow />);
    mocks.requestWebPasswordReset.mockResolvedValue(REQUEST_SUCCESS);
    fillEmail('user@example.com');
    fireEvent.click(screen.getByRole('button', { name: /gửi mã đặt lại/i }));
    await screen.findByLabelText('Mã đặt lại');

    fireEvent.change(screen.getByLabelText('Mã đặt lại'), { target: { value: '048291' } });
    const slots = Array.from(container.querySelectorAll('[data-otp-slot]'));
    expect(slots).toHaveLength(6);
    expect(slots.map((slot) => slot.textContent)).toEqual(['0', '4', '8', '2', '9', '1']);
  });

  it('allows changing email from step 2 and clears entered OTP and passwords', async () => {
    await advanceToResetForm('user@example.com');
    fillResetForm({ code: '123456', password: 'NewPassword1!' });

    fireEvent.click(screen.getByRole('button', { name: /đổi email/i }));
    expect(screen.getByLabelText('Địa chỉ email')).toBeDefined();
    expect((screen.getByLabelText('Địa chỉ email') as HTMLInputElement).value).toBe('user@example.com');
    expect(screen.queryByLabelText('Mã đặt lại')).toBeNull();
  });

  it('updates live password requirement checklist and confirm match indicator', async () => {
    await advanceToResetForm();
    fireEvent.change(screen.getByLabelText(/^Mật khẩu mới/), { target: { value: 'StrongPass1!' } });
    fireEvent.change(screen.getByLabelText('Xác nhận mật khẩu mới'), { target: { value: 'StrongPass1!' } });

    expect(screen.getByText('Từ 8 ký tự')).toBeDefined();
    expect(screen.getByText('Chữ hoa & chữ thường')).toBeDefined();
    expect(screen.getByText('1 chữ số')).toBeDefined();
    expect(screen.getByText('1 ký tự đặc biệt')).toBeDefined();
    expect(screen.getByText('Mật khẩu khớp')).toBeDefined();
  });
});

describe('PasswordRecoveryFlow Đổi email cooldown protection', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('blocks re-requesting the same email via Đổi email during the 60s cooldown and lets user resume code entry', async () => {
    vi.useFakeTimers();
    mocks.requestWebPasswordReset.mockResolvedValue(REQUEST_SUCCESS);
    render(<PasswordRecoveryFlow />);
    fillEmail('user@example.com');
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /gửi mã đặt lại/i }));
    });
    expect(mocks.requestWebPasswordReset).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: /đổi email/i }));
    const sendButton = screen.getByRole('button', { name: /gửi mã đặt lại/i }) as HTMLButtonElement;
    expect(sendButton.disabled).toBe(true);
    expect(sendButton.textContent).toContain('(60s)');

    fireEvent.click(sendButton);
    expect(mocks.requestWebPasswordReset).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: /nhập mã đã nhận/i }));
    expect(screen.getByLabelText('Mã đặt lại')).toBeDefined();
  });

  it('allows requesting immediately after Đổi email when switching to a different email', async () => {
    vi.useFakeTimers();
    mocks.requestWebPasswordReset.mockResolvedValue(REQUEST_SUCCESS);
    render(<PasswordRecoveryFlow />);
    fillEmail('typo@example.com');
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /gửi mã đặt lại/i }));
    });

    fireEvent.click(screen.getByRole('button', { name: /đổi email/i }));
    expect((screen.getByRole('button', { name: /gửi mã đặt lại/i }) as HTMLButtonElement).disabled).toBe(true);

    fillEmail('correct@example.com');
    const sendButton = screen.getByRole('button', { name: /gửi mã đặt lại/i }) as HTMLButtonElement;
    expect(sendButton.disabled).toBe(false);

    await act(async () => {
      fireEvent.click(sendButton);
    });
    expect(mocks.requestWebPasswordReset).toHaveBeenCalledTimes(2);
    expect(mocks.requestWebPasswordReset).toHaveBeenLastCalledWith('correct@example.com');
  });

  it('keeps active cooldown for the same email after navigating Quay lại đăng nhập (unmount + remount)', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-11-25T10:00:00.000Z'));
    mocks.requestWebPasswordReset.mockResolvedValue(REQUEST_SUCCESS);

    const { unmount } = render(<PasswordRecoveryFlow />);
    fillEmail('user@example.com');
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /gửi mã đặt lại/i }));
    });
    expect(mocks.requestWebPasswordReset).toHaveBeenCalledTimes(1);

    // 18 seconds pass, then user leaves via Quay lại đăng nhập (component unmounts).
    await act(async () => {
      vi.advanceTimersByTime(18_000);
    });
    unmount();

    // User comes back to /forgot-password (fresh mount) and enters the same email.
    render(<PasswordRecoveryFlow />);
    expect(screen.getByLabelText('Địa chỉ email')).toBeDefined();
    fillEmail('USER@example.com');

    const sendButton = screen.getByRole('button', { name: /gửi mã đặt lại/i }) as HTMLButtonElement;
    expect(sendButton.disabled).toBe(true);
    expect(sendButton.textContent).toContain('(42s)');

    fireEvent.click(sendButton);
    expect(mocks.requestWebPasswordReset).toHaveBeenCalledTimes(1);

    // User can resume Step 2 with the remaining 42s countdown still intact.
    fireEvent.click(screen.getByRole('button', { name: /nhập mã đã nhận/i }));
    expect(screen.getByLabelText('Mã đặt lại')).toBeDefined();
    const resendButton = screen.getByRole('button', { name: /gửi lại mã/i }) as HTMLButtonElement;
    expect(resendButton.disabled).toBe(true);
    expect(resendButton.textContent).toContain('(42s)');
  });
});
