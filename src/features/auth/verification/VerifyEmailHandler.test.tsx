import { render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { VerifyEmailHandler } from './VerifyEmailHandler';

const firebaseMocks = vi.hoisted(() => ({ applyActionCode: vi.fn(), checkActionCode: vi.fn() }));
const apiMocks = vi.hoisted(() => ({ saveTokens: vi.fn(), verifyEmail: vi.fn(), webVerifyEmail: vi.fn() }));
const authState = vi.hoisted(() => ({
  currentUser: null as null | {
    email: string | null;
    getIdToken: ReturnType<typeof vi.fn>;
    reload: ReturnType<typeof vi.fn>;
  },
}));

vi.mock('firebase/auth', () => ({
  applyActionCode: firebaseMocks.applyActionCode,
  checkActionCode: firebaseMocks.checkActionCode,
}));
vi.mock('@/lib/firebase', () => ({ getFirebaseAuth: () => authState }));
vi.mock('@/lib/authApi', () => apiMocks);

describe('VerifyEmailHandler', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    authState.currentUser = {
      email: 'traveler@example.com',
      getIdToken: vi.fn().mockResolvedValue('verified-token'),
      reload: vi.fn().mockResolvedValue(undefined),
    };
    firebaseMocks.applyActionCode.mockResolvedValue(undefined);
    firebaseMocks.checkActionCode.mockResolvedValue({
      data: { email: 'traveler@example.com' },
    });
    apiMocks.webVerifyEmail.mockResolvedValue({ emailVerified: true });
  });

  it('syncs traveler verification through the Web verify-only endpoint without creating a session', async () => {
    render(<VerifyEmailHandler mode="verifyEmail" oobCode="valid-code" />);

    expect(await screen.findByText('Đã xác minh email!')).toBeDefined();
    expect(apiMocks.webVerifyEmail).toHaveBeenCalledWith('verified-token');
    expect(apiMocks.verifyEmail).not.toHaveBeenCalled();
    expect(apiMocks.saveTokens).not.toHaveBeenCalled();
  });

  it('does not show success when the link is opened without a Firebase session', async () => {
    authState.currentUser = null;
    render(<VerifyEmailHandler mode="verifyEmail" oobCode="valid-code" />);

    expect(await screen.findByText('Xác minh chưa hoàn tất')).toBeDefined();
    expect(screen.queryByText('Đã xác minh email!')).toBeNull();
    expect(apiMocks.webVerifyEmail).not.toHaveBeenCalled();
    expect(apiMocks.verifyEmail).not.toHaveBeenCalled();
  });

  it('syncs an operator with web verification without issuing traveler tokens', async () => {
    render(<VerifyEmailHandler mode="verifyEmail" oobCode="valid-code" flow="operator" />);
    expect(await screen.findByText('Đã xác minh email!')).toBeDefined();
    expect(apiMocks.webVerifyEmail).toHaveBeenCalledWith('verified-token');
    expect(apiMocks.verifyEmail).not.toHaveBeenCalled();
    expect(apiMocks.saveTokens).not.toHaveBeenCalled();
  });

  it('does not show success when Backend synchronization fails', async () => {
    apiMocks.webVerifyEmail.mockRejectedValue({
      code: 'MSG127',
      message: 'database host db-prod-01 unavailable',
      status: 500,
    });
    render(<VerifyEmailHandler mode="verifyEmail" oobCode="valid-code" />);

    expect(await screen.findByText('Xác minh chưa hoàn tất')).toBeDefined();
    expect(screen.queryByText('Đã xác minh email!')).toBeNull();
    expect(screen.queryByText(/db-prod-01/)).toBeNull();
    expect(apiMocks.saveTokens).not.toHaveBeenCalled();
  });

  it('does not sync a verification link using a different signed-in Firebase user', async () => {
    if (authState.currentUser) {
      authState.currentUser.email = 'other@example.com';
    }
    render(<VerifyEmailHandler mode="verifyEmail" oobCode="valid-code" />);

    expect(await screen.findByText('Xác minh chưa hoàn tất')).toBeDefined();
    expect(screen.queryByText('Đã xác minh email!')).toBeNull();
    expect(apiMocks.webVerifyEmail).not.toHaveBeenCalled();
    expect(apiMocks.verifyEmail).not.toHaveBeenCalled();
  });

  it('maps an invalid Firebase action code without exposing the SDK message', async () => {
    firebaseMocks.applyActionCode.mockRejectedValue(
      Object.assign(new Error('Firebase: Error (auth/invalid-action-code).'), {
        code: 'auth/invalid-action-code',
      }),
    );
    render(<VerifyEmailHandler mode="verifyEmail" oobCode="invalid-code" />);

    expect(
      await screen.findByText(
        'Liên kết xác minh không hợp lệ, đã hết hạn hoặc đã được sử dụng.',
      ),
    ).toBeDefined();
    await waitFor(() => {
      expect(screen.queryByText(/Firebase: Error/)).toBeNull();
    });
  });
});

describe('TM-245 VerifyEmailHandler return target', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    authState.currentUser = {
      email: 'traveler@example.com',
      getIdToken: vi.fn().mockResolvedValue('verified-token'),
      reload: vi.fn().mockResolvedValue(undefined),
    };
    firebaseMocks.applyActionCode.mockResolvedValue(undefined);
    firebaseMocks.checkActionCode.mockResolvedValue({ data: { email: 'traveler@example.com' } });
    apiMocks.webVerifyEmail.mockResolvedValue({ emailVerified: true });
  });

  it('sends the verified Traveler to sign-in with the booking return target', async () => {
    render(<VerifyEmailHandler mode="verifyEmail" oobCode="valid-code" returnUrl="/tours/5/book" />);

    expect(await screen.findByText('Đã xác minh email!')).toBeDefined();
    expect(screen.getByRole('link', { name: /Đến trang đăng nhập/ }).getAttribute('href')).toBe(
      '/sign-in?returnUrl=%2Ftours%2F5%2Fbook',
    );
  });

  // Firebase's hosted action page applies the code itself, then "Continue" lands on
  // /verify-email?returnUrl=… with no mode/oobCode. That is a hand-off, not a broken link.
  it('treats a hosted-page continue (returnUrl only) as a sign-in hand-off, not a failure', () => {
    render(<VerifyEmailHandler returnUrl="/tours/180/book?scheduleId=741" />);

    expect(screen.getByText('Tiếp tục đăng nhập')).toBeDefined();
    expect(screen.queryByText('Xác minh thất bại')).toBeNull();
    expect(screen.queryByText('Đã xác minh email!')).toBeNull();
    expect(screen.getByRole('link', { name: /Đến trang đăng nhập/ }).getAttribute('href')).toBe(
      '/sign-in?returnUrl=%2Ftours%2F180%2Fbook%3FscheduleId%3D741',
    );
    expect(firebaseMocks.checkActionCode).not.toHaveBeenCalled();
    expect(firebaseMocks.applyActionCode).not.toHaveBeenCalled();
    expect(apiMocks.webVerifyEmail).not.toHaveBeenCalled();
  });

  it('does not claim the email is verified on the hand-off screen', () => {
    render(<VerifyEmailHandler returnUrl="/tours/5/book" />);

    expect(screen.queryByText(/Đã xác minh/)).toBeNull();
    expect(screen.getByText(/Nếu bạn vừa xác minh email/)).toBeDefined();
  });

  it('still fails when a partial or wrong Firebase link carries a returnUrl', () => {
    const { unmount } = render(<VerifyEmailHandler mode="verifyEmail" returnUrl="/tours/5/book" />);
    expect(screen.getByText('Xác minh thất bại')).toBeDefined();
    unmount();

    render(<VerifyEmailHandler mode="resetPassword" oobCode="abc" returnUrl="/tours/5/book" />);
    expect(screen.getByText('Xác minh thất bại')).toBeDefined();
  });

  it('TM-252: hands off to sign-in when the hosted page continues without a returnUrl', () => {
    render(<VerifyEmailHandler isContinueStep />);

    expect(screen.getByText('Tiếp tục đăng nhập')).toBeDefined();
    expect(screen.queryByText('Xác minh thất bại')).toBeNull();
    expect(screen.queryByText(/Đã xác minh/)).toBeNull();
    expect(screen.queryByText(/quay lại trang đang xem/)).toBeNull();
    expect(screen.getByRole('link', { name: /Đến trang đăng nhập/ }).getAttribute('href')).toBe('/sign-in');
    expect(firebaseMocks.applyActionCode).not.toHaveBeenCalled();
    expect(apiMocks.webVerifyEmail).not.toHaveBeenCalled();
  });

  it('TM-252: still fails when a partial or wrong Firebase link carries the continue step', () => {
    const { unmount } = render(<VerifyEmailHandler mode="verifyEmail" isContinueStep />);
    expect(screen.getByText('Xác minh thất bại')).toBeDefined();
    unmount();

    render(<VerifyEmailHandler mode="resetPassword" oobCode="abc" isContinueStep />);
    expect(screen.getByText('Xác minh thất bại')).toBeDefined();
  });

  it('keeps the existing failure screen when opened with nothing at all', () => {
    render(<VerifyEmailHandler />);

    expect(screen.getByText('Xác minh thất bại')).toBeDefined();
    expect(screen.getByText('Thiếu mã xác minh hoặc liên kết không hợp lệ.')).toBeDefined();
  });
});
