export const operatorMessages: Record<string, string> = {
  MSG01: 'Vui lòng nhập thông tin này.',
  MSG02: 'Email không đúng định dạng. Vui lòng nhập email hợp lệ (ví dụ: user@example.com).',
  MSG03: 'Email này đã có tài khoản. Vui lòng đăng nhập hoặc dùng email khác.',
  MSG04: 'Số điện thoại không hợp lệ. Số điện thoại gồm 10 chữ số và bắt đầu bằng 0.',
  MSG05: 'Mật khẩu phải có ít nhất 8 ký tự, gồm chữ hoa, chữ thường, chữ số và ký tự đặc biệt.',
  MSG06: 'Mật khẩu nhập lại không khớp.',
  MSG07: 'Đăng ký tài khoản thành công! Vui lòng xác minh Email/OTP để kích hoạt tài khoản.',
  MSG08: 'Hồ sơ doanh nghiệp của bạn đã được gửi để xác minh. Quản trị viên sẽ duyệt trong 1-2 ngày làm việc.',
  MSG157: 'Vui lòng tải lên giấy phép kinh doanh.',
  MSG158: 'Loại tệp không được hỗ trợ hoặc tệp vượt quá dung lượng cho phép.',
  MSG159: 'Số giấy phép kinh doanh hoặc mã số thuế này đã được đăng ký.',
  MSG160: 'Đã có hồ sơ đang chờ duyệt cho thông tin doanh nghiệp này.',
  MSG161: 'Chỉ hồ sơ bị từ chối mới được nộp lại.',
  MSG162: 'Đã nộp lại hồ sơ. Hồ sơ đang chờ quản trị viên duyệt.',
  OPERATOR_TAX_CODE_INVALID: 'Mã số thuế gồm 10 chữ số, hoặc 10 chữ số kèm dấu gạch nối và 3 chữ số (ví dụ: 0315678901-001).',
  OPERATOR_TRAVEL_LICENSE_INVALID: 'Số giấy phép lữ hành phải theo mẫu 79-0123/2026/TCDL-GPLHQT hoặc 01-0456/2025/SDL-GPLHND.',
  MSG127: 'TripMate tạm thời chưa xử lý được yêu cầu. Vui lòng kiểm tra kết nối rồi thử lại.',
  MSG_TOS: 'Bạn cần đồng ý với Điều khoản dịch vụ, Chính sách bảo mật và Thỏa thuận đối tác.',
  AUTH_TOKEN_MISSING: 'Phiên đăng ký đã hết hạn. Vui lòng đăng nhập bằng đúng email đó rồi thử lại.',
  AUTH_TOKEN_INVALID: 'Phiên đăng ký đã hết hạn. Vui lòng đăng nhập bằng đúng email đó rồi thử lại.',
  AUTH_EMAIL_MISMATCH: 'Email đăng ký không khớp với tài khoản Firebase. Vui lòng dùng cùng một email.',
  'auth.request_invalid': 'Vui lòng sửa các trường được đánh dấu.',
};

export const operatorFieldMessages: Record<string, Record<string, string>> = {
  taxCode: {
    MSG159: 'Mã số thuế này đã được đăng ký.',
  },
  businessLicenseNo: {
    MSG159: 'Số giấy phép kinh doanh này đã được đăng ký.',
  },
  licenceNumber: {
    MSG159: 'Số giấy phép kinh doanh này đã được đăng ký.',
  },
};

export function operatorMessage(code: string | undefined): string {
  return code && Object.hasOwn(operatorMessages, code) ? operatorMessages[code] : operatorMessages.MSG127;
}

export function operatorFieldMessage(field: string, code: string | undefined): string {
  if (code && operatorFieldMessages[field]?.[code]) {
    return operatorFieldMessages[field][code];
  }
  return operatorMessage(code);
}
