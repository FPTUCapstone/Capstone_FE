/**
 * Error message mapping — single source of truth for FE.
 * Mirrors UC-01-spec.md §5 Message Mapping table.
 */
export const AUTH_ERROR_MESSAGES: Record<string, string> = {
  // Report 3 standard MSGxx codes
  MSG01: 'Trường này là bắt buộc.',
  MSG02: 'Email không đúng định dạng. Vui lòng nhập email hợp lệ (ví dụ: user@example.com).',
  MSG03: 'Email này đã có tài khoản. Vui lòng đăng nhập hoặc dùng email khác.',
  MSG04: 'Số điện thoại không hợp lệ. Số điện thoại phải gồm 10 chữ số và bắt đầu bằng 0.',
  MSG_PHONE_DUP: 'Số điện thoại này đã được đăng ký cho tài khoản khác.',
  MSG05: 'Mật khẩu phải có ít nhất 8 ký tự, gồm chữ hoa, chữ thường, chữ số và ký tự đặc biệt.',
  MSG06: 'Mật khẩu không khớp. Vui lòng nhập lại.',
  MSG_TOS: 'Bạn cần đồng ý Điều khoản dịch vụ và Chính sách bảo mật để tiếp tục.',
  MSG07: 'Đăng ký tài khoản thành công! Vui lòng kiểm tra email để nhận liên kết xác minh.',
  MSG14: 'Liên kết xác minh không hợp lệ, đã hết hạn hoặc đã được sử dụng.',
  MSG_COOLDOWN: 'Vui lòng chờ trước khi yêu cầu email xác minh khác.',
  MSG_UNVERIFIED: 'Vui lòng xác minh email trước khi đăng nhập.',
  MSG_EMAIL_NOT_VERIFIED: 'Email của bạn chưa được xác minh. Vui lòng bấm vào liên kết xác minh đã gửi tới email.',
  MSG_USER_NOT_FOUND: 'Không tìm thấy tài khoản. Vui lòng đăng ký trước.',
  MSG_EMAIL_SEND_FAILED: 'Không thể gửi email xác minh. Vui lòng thử lại.',
  MSG_GOOGLE_TOKEN_INVALID: 'Mã xác thực Google không hợp lệ. Vui lòng thử lại.',
  MSG_RESEND_SUCCESS: 'Đã gửi liên kết xác minh mới. Vui lòng kiểm tra email.',
  MSG127: 'Đã xảy ra lỗi. Vui lòng thử lại sau.',

  // Backend AUTH_* error codes (ProblemDetails errorCode values)
  AUTH_TOKEN_INVALID: 'Mã xác thực không hợp lệ hoặc đã hết hạn. Vui lòng thử lại.',
  'auth.admin_google_sign_in_disabled':
    'Tài khoản quản trị phải đăng nhập bằng email và mật khẩu.',
  AUTH_EMAIL_MISMATCH:
    'The email address does not match the account used for registration. Please try again with the same email address.',

  // Semantic Message Codes
  REGISTER_SUCCESS: 'Đăng ký tài khoản thành công! Vui lòng kiểm tra email để nhận liên kết xác minh.',
  VERIFICATION_EMAIL_SENT: 'Mã xác minh đã được gửi tới email của bạn.',
  GOOGLE_REGISTER_SUCCESS: 'Đăng ký bằng Google thành công! Chào mừng bạn đến với TripMate.',
  EMAIL_VERIFIED: 'Xác minh email thành công! Chào mừng bạn đến với TripMate.',
  FULL_NAME_REQUIRED: 'Vui lòng nhập họ tên.',
  FULL_NAME_INVALID: 'Họ tên không hợp lệ.',
  EMAIL_REQUIRED: 'Vui lòng nhập email.',
  EMAIL_INVALID: 'Email không đúng định dạng. Vui lòng nhập email hợp lệ.',
  EMAIL_ALREADY_EXISTS: 'Email này đã có tài khoản. Vui lòng đăng nhập hoặc dùng email khác.',
  ACCOUNT_ALREADY_ACTIVE: 'Tài khoản này đã được xác minh. Vui lòng đăng nhập.',
  ACCOUNT_PENDING_VERIFICATION: 'Email này đang chờ xác minh. Vui lòng nhập mã OTP hoặc gửi lại mã xác minh.',
  PASSWORD_REQUIRED: 'Vui lòng nhập mật khẩu.',
  PASSWORD_TOO_SHORT: 'Mật khẩu phải có ít nhất 8 ký tự.',
  PASSWORD_POLICY_INVALID: 'Mật khẩu phải có ít nhất 8 ký tự, gồm chữ hoa, chữ thường, chữ số và ký tự đặc biệt.',
  PASSWORD_CONFIRM_REQUIRED: 'Vui lòng xác nhận mật khẩu.',
  PASSWORD_CONFIRM_MISMATCH: 'Mật khẩu không khớp. Vui lòng nhập lại.',
  PHONE_INVALID: 'Số điện thoại không hợp lệ. Số điện thoại phải gồm 10 chữ số và bắt đầu bằng 0.',
  PHONE_ALREADY_EXISTS: 'Số điện thoại này đã được đăng ký cho tài khoản khác.',
  TERMS_REQUIRED: 'Bạn cần đồng ý Điều khoản dịch vụ và Chính sách bảo mật để tiếp tục.',
  GOOGLE_LOGIN_CANCELLED: 'Đã hủy đăng nhập bằng Google.',
  GOOGLE_TOKEN_INVALID: 'Mã xác thực Google không hợp lệ.',
  GOOGLE_REGISTER_FAILED: 'Đăng nhập bằng Google thất bại. Vui lòng thử lại.',
  NETWORK_ERROR: 'Không có kết nối internet. Vui lòng kiểm tra kết nối và thử lại.',
  REQUEST_TIMEOUT: 'Yêu cầu quá thời gian chờ. Vui lòng thử lại.',
  SERVER_ERROR: 'Máy chủ gặp lỗi. Vui lòng thử lại sau.',
  SERVICE_UNAVAILABLE: 'Dịch vụ TripMate tạm thời gián đoạn. Vui lòng thử lại sau.',
  UNKNOWN_ERROR: 'Đã xảy ra lỗi không xác định. Vui lòng thử lại.',
};

/**
 * Map a BE error code and/or server-returned message to a user-facing message.
 *
 * Only known message codes and exact allow-listed user-facing messages are returned.
 * Unknown Backend text is replaced with the generic fallback.
 */
export function mapAuthError(code?: string, serverMessage?: string): string {
  if (code && AUTH_ERROR_MESSAGES[code]) {
    return AUTH_ERROR_MESSAGES[code];
  }
  if (serverMessage && Object.values(AUTH_ERROR_MESSAGES).includes(serverMessage)) {
    return serverMessage;
  }
  return AUTH_ERROR_MESSAGES.MSG127;
}

type ErrorWithCode = {
  code?: unknown;
};

const FIREBASE_ERROR_MESSAGES: Record<string, string> = {
  'auth/email-already-in-use': AUTH_ERROR_MESSAGES.EMAIL_ALREADY_EXISTS,
  'auth/expired-action-code': AUTH_ERROR_MESSAGES.MSG14,
  'auth/invalid-action-code': AUTH_ERROR_MESSAGES.MSG14,
  'auth/invalid-email': AUTH_ERROR_MESSAGES.EMAIL_INVALID,
  'auth/network-request-failed': AUTH_ERROR_MESSAGES.NETWORK_ERROR,
  'auth/too-many-requests':
    'Bạn đã thử quá nhiều lần. Vui lòng chờ vài phút rồi thử lại.',
  'auth/weak-password': AUTH_ERROR_MESSAGES.PASSWORD_POLICY_INVALID,
};

/** Map Firebase errors by their stable code and never expose SDK/internal messages. */
export function mapFirebaseAuthError(error: unknown, fallback = AUTH_ERROR_MESSAGES.MSG127): string {
  if (typeof error === 'object' && error !== null) {
    const code = (error as ErrorWithCode).code;
    if (typeof code === 'string' && FIREBASE_ERROR_MESSAGES[code]) {
      return FIREBASE_ERROR_MESSAGES[code];
    }
  }

  return fallback;
}

/** Map a structured Backend error by code; unknown response text is not user-facing. */
export function getApiErrorMessage(error: unknown, fallback = AUTH_ERROR_MESSAGES.MSG127): string {
  if (typeof error === 'object' && error !== null) {
    const code = (error as ErrorWithCode).code;
    if (typeof code === 'string' && AUTH_ERROR_MESSAGES[code]) {
      return AUTH_ERROR_MESSAGES[code];
    }
  }

  return fallback;
}

/** Extract the first field-level error from a 400 BE errors object. */
export function extractFieldErrors(
  errors: Record<string, string | string[]> | undefined,
): Record<string, string> {
  if (!errors) return {};
  const mapped: Record<string, string> = {};
  for (const [field, raw] of Object.entries(errors)) {
    const val = Array.isArray(raw) ? raw[0] : raw;
    // Map known codes or allow-listed copy; replace unexpected Backend text with a safe fallback.
    mapped[field] = mapAuthError(val, val);
  }
  return mapped;
}

/** Check if an error object/string is a Firebase rate-limit (auth/too-many-requests) error. */
export function isTooManyRequestsError(err: unknown): boolean {
  if (!err) return false;
  if (typeof err === 'string') {
    return err.includes('auth/too-many-requests') || err.includes('too-many-requests');
  }
  if (typeof err === 'object') {
    const e = err as { code?: string; message?: string };
    if (e.code === 'auth/too-many-requests' || e.code === 'too-many-requests') return true;
    if (typeof e.message === 'string' && (e.message.includes('auth/too-many-requests') || e.message.includes('too-many-requests'))) return true;
  }
  return false;
}

/** Password/Web-only copy; never matches raw server or Firebase messages. */
export function mapPasswordSignInError(error: unknown): string {
  const value = error && typeof error === 'object' ? error as { code?: string; status?: number } : {};
  const messages: Record<string, string> = {
    'auth.invalid_credentials': 'Email hoặc mật khẩu không đúng. Vui lòng thử lại.',
    MSG_UNVERIFIED: 'Vui lòng xác minh email trước khi đăng nhập.',
    'auth.account_locked': 'Tài khoản của bạn đã bị khóa. Vui lòng liên hệ hỗ trợ.',
    'auth.login_temporarily_locked': 'Bạn đã đăng nhập sai quá nhiều lần. Tài khoản tạm khóa 15 phút. Vui lòng thử lại sau.',
    'auth.account_inactive': 'Tài khoản của bạn không còn hoạt động. Vui lòng liên hệ hỗ trợ.',
    'auth.admin_access_required': 'T\u00e0i kho\u1ea3n n\u00e0y kh\u00f4ng c\u00f3 quy\u1ec1n truy c\u1eadp khu v\u1ef1c qu\u1ea3n tr\u1ecb. Vui l\u00f2ng \u0111\u0103ng nh\u1eadp t\u1ea1i trang d\u00e0nh cho ng\u01b0\u1eddi d\u00f9ng.',
    'auth.account_state_unresolved': 'Ch\u01b0a th\u1ec3 x\u00e1c \u0111\u1ecbnh tr\u1ea1ng th\u00e1i t\u00e0i kho\u1ea3n. Vui l\u00f2ng li\u00ean h\u1ec7 h\u1ed7 tr\u1ee3.',
    'auth.request_invalid': 'Không thể gửi yêu cầu đăng nhập. Vui lòng kiểm tra thông tin và thử lại.',
    INVALID_AUTH_CONTEXT: 'Ch\u01b0a th\u1ec3 ho\u00e0n t\u1ea5t \u0111\u0103ng nh\u1eadp. Vui l\u00f2ng th\u1eed l\u1ea1i.',
  };
  if (error instanceof Error && error.message === 'INVALID_AUTH_CONTEXT') return messages.INVALID_AUTH_CONTEXT;
  if (value.code && messages[value.code]) return messages[value.code];
  if (value.status === 429) return 'Bạn đã thử quá nhiều lần. Vui lòng chờ rồi thử lại.';
  if (value.status === 415) return 'Không thể gửi yêu cầu đăng nhập. Vui lòng thử lại.';
  if (value.status === 500) return 'Đã xảy ra lỗi. Vui lòng thử lại sau.';
  if (value.status && [502, 503, 504].includes(value.status)) return 'Dịch vụ TripMate tạm thời gián đoạn. Vui lòng thử lại sau.';
  if (error instanceof TypeError) return 'Không thể kết nối tới TripMate. Vui lòng kiểm tra kết nối và thử lại.';
  return 'Không thể hoàn tất đăng nhập. Vui lòng thử lại sau.';
}

/** Web Google error copy is scoped separately from password/link verification. */
export function mapGoogleSignInError(error: unknown): string {
  const value = error && typeof error === 'object' ? error as { code?: string; status?: number } : {};
  const messages: Record<string, string> = {
    AUTH_TOKEN_MISSING: 'Không thể hoàn tất đăng nhập bằng Google. Vui lòng thử lại.',
    AUTH_TOKEN_INVALID: 'Không thể xác minh tài khoản Google. Vui lòng thử lại.',
    MSG_UNVERIFIED: 'Vui lòng xác minh email TripMate trước khi đăng nhập.',
    MSG_EMAIL_NOT_VERIFIED: 'Không xác nhận được email Google của bạn đã được xác minh. Vui lòng xác minh với Google rồi thử lại.',
    'auth.admin_google_sign_in_disabled': 'Tài khoản quản trị phải đăng nhập bằng email và mật khẩu.',
    'auth.firebase_unavailable': 'Dịch vụ xác thực Google tạm thời gián đoạn. Vui lòng thử lại sau.',
    'auth/popup-blocked': 'Vui lòng cho phép cửa sổ bật lên cho TripMate rồi thử lại.',
    'auth/network-request-failed': 'Không thể kết nối tới TripMate. Vui lòng kiểm tra kết nối và thử lại.',
    'auth/too-many-requests': 'Bạn đã thử quá nhiều lần. Vui lòng chờ vài phút rồi thử lại.',
  };
  if (value.code && messages[value.code]) return messages[value.code];
  return mapPasswordSignInError(error);
}

/** Recovery token errors refer to Firebase ID-token evidence, not email-action links. */
export function mapWebRecoveryError(error: unknown): string {
  const value = error && typeof error === 'object' ? error as { code?: string; status?: number } : {};
  const messages: Record<string, string> = {
    MSG14: 'Your verification session is invalid or has expired. Please sign in and try again.',
    MSG_EMAIL_NOT_VERIFIED: 'Vui lòng xác minh email trước khi đăng nhập.',
    AUTH_HEADER_MISSING: 'Unable to confirm email verification. Please sign in and try again.',
    'auth.verification_email_missing': 'Unable to identify the email being verified. Please sign in and try again.',
    MSG_USER_NOT_FOUND: 'Không tìm thấy tài khoản. Vui lòng đăng ký trước.',
    'auth.verification_unavailable': 'Email verification is temporarily unavailable. Please try again later.',
    MSG_EMAIL_SEND_FAILED: 'Không thể gửi email xác minh. Vui lòng thử lại.',
    MSG_COOLDOWN: 'Vui lòng chờ trước khi yêu cầu email xác minh khác.',
    'auth.verification_resend_not_allowed': 'This account no longer needs email verification.',
    'auth.invalid_credentials': 'Email hoặc mật khẩu không đúng. Vui lòng thử lại.',
    FIREBASE_SESSION_MISMATCH: 'Please sign in with the email you want to verify before requesting a new link.',
    'auth/invalid-credential': 'Email hoặc mật khẩu không đúng. Vui lòng thử lại.',
    'auth/wrong-password': 'Email hoặc mật khẩu không đúng. Vui lòng thử lại.',
    'auth/user-not-found': 'Email hoặc mật khẩu không đúng. Vui lòng thử lại.',
    'auth/invalid-email': 'Email không đúng định dạng. Vui lòng nhập email hợp lệ.',
    'auth/network-request-failed': 'Không thể kết nối tới TripMate. Vui lòng kiểm tra kết nối và thử lại.',
    'auth/too-many-requests': 'Bạn đã thử quá nhiều lần. Vui lòng chờ vài phút rồi thử lại.',
  };
  if (value.code && messages[value.code]) return messages[value.code];
  return mapPasswordSignInError(error);
}

/**
 * UC-06 password reset errors. MSG14 gets reset-specific copy here instead of
 * rewording the shared entry, which email-verification flows still rely on.
 * The mapping is stateless: the Backend owns wrong-attempt counting and OTP
 * validity, so repeated MSG14 responses map identically and no remaining-
 * attempt count is ever produced.
 */
export function mapPasswordResetError(error: unknown): string {
  const value = error && typeof error === 'object' ? error as { code?: string; status?: number } : {};
  if (value.code === 'MSG14') {
    return 'Mã xác minh không đúng hoặc đã hết hạn. Vui lòng thử lại hoặc yêu cầu mã mới.';
  }
  if (value.status === 429) {
    return 'Bạn đã thử quá nhiều lần. Vui lòng chờ rồi thử lại.';
  }
  if (error instanceof TypeError) {
    return 'Không thể kết nối tới TripMate. Vui lòng kiểm tra kết nối và thử lại.';
  }
  if (value.code && AUTH_ERROR_MESSAGES[value.code]) {
    return AUTH_ERROR_MESSAGES[value.code];
  }
  return AUTH_ERROR_MESSAGES.MSG127;
}
