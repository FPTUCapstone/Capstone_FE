import { describe, expect, it } from 'vitest';

import {
  extractFieldErrors,
  getApiErrorMessage,
  mapFirebaseAuthError,
  mapPasswordResetError,
  mapPasswordSignInError,
  mapWebRecoveryError,
} from './authErrorMapper';

describe('auth error mapping', () => {
  it('directs administrators rejected by Google to email/password', () => {
    expect(getApiErrorMessage({
      code: 'auth.admin_google_sign_in_disabled', status: 403, message: 'internal detail',
    })).toBe('Tài khoản quản trị phải đăng nhập bằng email và mật khẩu.');
  });

  it('maps a structured Backend duplicate-account error by code', () => {
    expect(
      getApiErrorMessage({
        code: 'MSG03',
        message: 'internal backend detail',
        status: 409,
      }),
    ).toBe('Email này đã có tài khoản. Vui lòng đăng nhập hoặc dùng email khác.');
  });

  it('maps MSG_PHONE_DUP to its specific message', () => {
    expect(
      getApiErrorMessage({
        code: 'MSG_PHONE_DUP',
        message: 'internal backend detail',
        status: 400,
      }),
    ).toBe('Số điện thoại này đã được đăng ký cho tài khoản khác.');
  });

  it('maps AUTH_TOKEN_INVALID to a specific message instead of the MSG127 fallback', () => {
    const message = getApiErrorMessage({
      code: 'AUTH_TOKEN_INVALID',
      message: 'internal backend detail',
      status: 401,
    });

    expect(message).toBe(
      'Mã xác thực không hợp lệ hoặc đã hết hạn. Vui lòng thử lại.',
    );
    expect(message).not.toBe('Đã xảy ra lỗi. Vui lòng thử lại sau.');
  });

  it('maps AUTH_EMAIL_MISMATCH to a specific message instead of the MSG127 fallback', () => {
    const message = getApiErrorMessage({
      code: 'AUTH_EMAIL_MISMATCH',
      message: 'internal backend detail',
      status: 400,
    });

    expect(message).toBe(
      'The email address does not match the account used for registration. Please try again with the same email address.',
    );
    expect(message).not.toBe('Đã xảy ra lỗi. Vui lòng thử lại sau.');
  });

  it('still falls back to the generic message for unknown codes', () => {
    expect(
      getApiErrorMessage({
        code: 'AUTH_TOKEN_MISSING',
        message: 'internal backend detail',
        status: 400,
      }),
    ).toBe('Đã xảy ra lỗi. Vui lòng thử lại sau.');
  });

  it('does not expose an unknown Backend response message', () => {
    expect(
      getApiErrorMessage({
        code: 'UNEXPECTED_INTERNAL_CODE',
        message: 'database host db-prod-01 rejected the request',
        status: 500,
      }),
    ).toBe('Đã xảy ra lỗi. Vui lòng thử lại sau.');
  });

  it('does not expose an unknown Backend field-error message', () => {
    expect(extractFieldErrors({ Email: 'database host db-prod-01 rejected the request' })).toEqual({
      Email: 'Đã xảy ra lỗi. Vui lòng thử lại sau.',
    });
  });

  it.each([
    ['auth/email-already-in-use', 'Email này đã có tài khoản. Vui lòng đăng nhập hoặc dùng email khác.'],
    ['auth/invalid-email', 'Email không đúng định dạng. Vui lòng nhập email hợp lệ.'],
    ['auth/network-request-failed', 'Không có kết nối internet. Vui lòng kiểm tra kết nối và thử lại.'],
    ['auth/invalid-action-code', 'Liên kết xác minh không hợp lệ, đã hết hạn hoặc đã được sử dụng.'],
  ])('maps Firebase code %s without exposing its raw message', (code, expected) => {
    expect(mapFirebaseAuthError({ code, message: `Firebase: Error (${code}).` })).toBe(expected);
  });

  it('uses a safe fallback for an unknown Firebase error', () => {
    expect(
      mapFirebaseAuthError(
        { code: 'auth/internal-error', message: 'Firebase internal implementation detail' },
        'Registration failed. Please try again.',
      ),
    ).toBe('Registration failed. Please try again.');
  });
});

describe('UC-06 password reset error mapping', () => {
  const MSG14_RESET_COPY = 'Mã xác minh không đúng hoặc đã hết hạn. Vui lòng thử lại hoặc yêu cầu mã mới.';

  it('maps MSG14 to reset-specific safe feedback, not the email-verification wording', () => {
    const message = mapPasswordResetError({ code: 'MSG14', status: 400 });
    expect(message).toBe(MSG14_RESET_COPY);
    expect(message).not.toBe(mapWebRecoveryError({ code: 'MSG14', status: 400 }));
  });

  it('stays stateless: repeated MSG14 responses map identically with no attempt counter', () => {
    const first = mapPasswordResetError({ code: 'MSG14', status: 400 });
    const second = mapPasswordResetError({ code: 'MSG14', status: 400 });
    const third = mapPasswordResetError({ code: 'MSG14', status: 400 });
    expect(first).toBe(second);
    expect(second).toBe(third);
    // No remaining-attempt disclosure exists anywhere in the mapping output.
    expect(first).not.toMatch(/attempt/i);
  });

  it('maps MSG127 to the generic system-failure copy', () => {
    expect(mapPasswordResetError({ code: 'MSG127', status: 500 })).toBe(
      'Đã xảy ra lỗi. Vui lòng thử lại sau.',
    );
  });

  it('maps HTTP 429 to safe rate-limit feedback', () => {
    expect(mapPasswordResetError({ status: 429 })).toBe(
      'Bạn đã thử quá nhiều lần. Vui lòng chờ rồi thử lại.',
    );
  });

  it('maps a network failure to the existing connection feedback', () => {
    expect(mapPasswordResetError(new TypeError('Failed to fetch'))).toBe(
      'Không thể kết nối tới TripMate. Vui lòng kiểm tra kết nối và thử lại.',
    );
  });

  it('never leaks unknown raw Backend messages', () => {
    const message = mapPasswordResetError({
      code: 'AUTH_INTERNAL_ALIAS',
      message: 'SQL timeout on Users_PasswordHash at 10.0.0.4',
      status: 500,
    });
    expect(message).toBe('Đã xảy ra lỗi. Vui lòng thử lại sau.');
    expect(message).not.toContain('SQL');
  });

  it('preserves non-reset MSG14 behavior for email verification flows', () => {
    expect(mapWebRecoveryError({ code: 'MSG14', status: 400 })).toBe(
      'Your verification session is invalid or has expired. Please sign in and try again.',
    );
  });

  it('maps auth.login_temporarily_locked (HTTP 423) to the 15-minute temporary lockout copy', () => {
    const expected =
      'Bạn đã đăng nhập sai quá nhiều lần. Tài khoản tạm khóa 15 phút. Vui lòng thử lại sau.';
    const error = {
      code: 'auth.login_temporarily_locked',
      status: 423,
      message: 'internal backend lockout detail',
    };
    expect(mapPasswordSignInError(error)).toBe(expected);
    expect(mapWebRecoveryError(error)).toBe(expected);
  });
});
