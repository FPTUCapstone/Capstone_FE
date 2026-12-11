import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { VerifyAccountForm } from './VerifyAccountForm';

const mocks = vi.hoisted(() => ({
  currentUser: null as null | { email: string },
  sendEmailVerification: vi.fn(),
  signInWithEmailAndPassword: vi.fn(),
}));

vi.mock('firebase/auth', () => ({
  sendEmailVerification: mocks.sendEmailVerification,
  signInWithEmailAndPassword: mocks.signInWithEmailAndPassword,
}));
vi.mock('@/lib/firebase', () => ({ getFirebaseAuth: () => mocks }));

describe('VerifyAccountForm', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.currentUser = null;
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('explains that registration succeeded when the first email delivery failed', () => {
    render(<VerifyAccountForm email="traveler@example.com" deliveryFailed />);

    expect(
      screen.getByText(
        'Không gửi được email xác minh đầu tiên. Vui lòng yêu cầu liên kết mới bên dưới.',
      ),
    ).toBeDefined();
  });

  it('does not expose an internal resend error', async () => {
    mocks.currentUser = { email: 'traveler@example.com' };
    mocks.sendEmailVerification.mockRejectedValue(new Error('SMTP host smtp-prod-01 failed'));
    render(<VerifyAccountForm email="traveler@example.com" />);

    fireEvent.click(screen.getByRole('button', { name: 'Gửi lại email xác minh' }));

    expect(
      await screen.findByText(
        'Không thể gửi email xác minh. Vui lòng thử lại sau hoặc đăng nhập.',
      ),
    ).toBeDefined();
    expect(screen.queryByText('SMTP host smtp-prod-01 failed')).toBeNull();
  });

  it('resends through Firebase and starts the production cooldown', async () => {
    mocks.currentUser = { email: 'traveler@example.com' };
    mocks.sendEmailVerification.mockResolvedValue(undefined);
    render(<VerifyAccountForm email="traveler@example.com" deliveryFailed />);

    fireEvent.click(screen.getByRole('button', { name: 'Gửi lại email xác minh' }));

    expect(
      await screen.findByText('Đã gửi liên kết xác minh mới tới email của bạn.'),
    ).toBeDefined();
    expect(mocks.sendEmailVerification).toHaveBeenCalledOnce();
    expect(screen.getByRole('button', { name: 'Gửi lại email (60s)' }).hasAttribute('disabled')).toBe(
      true,
    );
  });

  it('blocks a second resend while the first request is still loading', async () => {
    let finishSending: (() => void) | undefined;
    mocks.currentUser = { email: 'traveler@example.com' };
    mocks.sendEmailVerification.mockReturnValue(
      new Promise<void>((resolve) => {
        finishSending = resolve;
      }),
    );
    render(<VerifyAccountForm email="traveler@example.com" />);

    const resendButton = screen.getByRole('button', { name: 'Gửi lại email xác minh' });
    fireEvent.click(resendButton);
    fireEvent.click(resendButton);

    expect(mocks.sendEmailVerification).toHaveBeenCalledOnce();
    expect(resendButton.hasAttribute('disabled')).toBe(true);
    expect(resendButton.getAttribute('aria-busy')).toBe('true');

    await act(async () => finishSending?.());
  });

  it('shows a safe rate-limit error and starts cooldown', async () => {
    mocks.currentUser = { email: 'traveler@example.com' };
    mocks.sendEmailVerification.mockRejectedValue({
      code: 'auth/too-many-requests',
      message: 'Firebase: Error (auth/too-many-requests).',
    });
    render(<VerifyAccountForm email="traveler@example.com" />);

    fireEvent.click(screen.getByRole('button', { name: 'Gửi lại email xác minh' }));

    expect(
      await screen.findByText(
        'Bạn đã gửi lại quá nhiều lần. Vui lòng chờ vài phút rồi thử lại.',
      ),
    ).toBeDefined();
    expect(screen.queryByText(/Firebase: Error/)).toBeNull();
    expect(screen.getByRole('button', { name: 'Gửi lại email (60s)' }).hasAttribute('disabled')).toBe(
      true,
    );
  });

  it('allows retry after the production cooldown expires', async () => {
    vi.useFakeTimers();
    mocks.currentUser = { email: 'traveler@example.com' };
    mocks.sendEmailVerification.mockResolvedValue(undefined);
    render(<VerifyAccountForm email="traveler@example.com" />);

    fireEvent.click(screen.getByRole('button', { name: 'Gửi lại email xác minh' }));
    await act(async () => undefined);

    act(() => vi.advanceTimersByTime(60_000));
    const retryButton = screen.getByRole('button', { name: 'Gửi lại email xác minh' });
    expect(retryButton.hasAttribute('disabled')).toBe(false);

    fireEvent.click(retryButton);
    await act(async () => undefined);
    expect(mocks.sendEmailVerification).toHaveBeenCalledTimes(2);
  });

  it('restores the matching operator Firebase session before resending an operator link', async () => {
    mocks.signInWithEmailAndPassword.mockResolvedValue({
      user: { email: 'operator@example.com' },
    });
    mocks.sendEmailVerification.mockResolvedValue(undefined);
    render(<VerifyAccountForm flow="operator" />);
    fireEvent.change(screen.getByLabelText('Email đăng ký'), {
      target: { value: 'operator@example.com' },
    });
    fireEvent.change(screen.getByLabelText('Mật khẩu để khôi phục phiên đăng ký'), {
      target: { value: 'Password1!' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Gửi lại email xác minh' }));
    expect(await screen.findByText('Đã gửi liên kết xác minh mới tới email của bạn.')).toBeDefined();
    expect(mocks.signInWithEmailAndPassword).toHaveBeenCalledWith(
      mocks, 'operator@example.com', 'Password1!',
    );
    expect(mocks.sendEmailVerification).toHaveBeenCalledWith(
      expect.objectContaining({ email: 'operator@example.com' }),
      expect.objectContaining({ url: expect.stringContaining('/verify-email?flow=operator&step=continue') }),
    );
  });
});

describe('TM-245 VerifyAccountForm return target', () => {
  it('keeps the return target on the sign-in link', () => {
    render(<VerifyAccountForm email="traveler@example.com" returnUrl="/tours/5/book" />);
    expect(screen.getByRole('link', { name: /Đến trang đăng nhập/ }).getAttribute('href')).toBe(
      '/sign-in?returnUrl=%2Ftours%2F5%2Fbook',
    );
  });
});
