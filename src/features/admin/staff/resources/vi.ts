export const adminStaffVi = {
  login: {
    backLabel: 'Quay lại TripMate',
    eyebrow: 'Quản trị TripMate',
    title: 'Đăng nhập quản trị',
    description:
      'Đăng nhập bằng tài khoản Quản trị viên hoặc Nhân viên được cấp quyền để vào khu vực quản trị.',
    emailLabel: 'Địa chỉ email',
    emailPlaceholder: 'staff@tripmate.com',
    passwordLabel: 'Mật khẩu',
    passwordPlaceholder: 'Nhập mật khẩu',
    forgotPassword: 'Quên mật khẩu',
    submitButton: 'Đăng nhập',
    footerNote:
      'Đăng nhập bằng tài khoản Quản trị viên hoặc Nhân viên đang hoạt động. Bạn sẽ cần đăng nhập lại khi phiên làm việc hết hạn.',
    invalidEmailError: 'Vui lòng nhập địa chỉ email hợp lệ.',
    requiredFieldError: 'Trường này là bắt buộc.',
    unavailableError: 'Tạm thời không thể đăng nhập. Vui lòng thử lại.',
    connectionError: 'Không thể kết nối. Vui lòng kiểm tra kết nối và thử lại.',
    logoutError: 'Không thể đăng xuất khỏi khu vực quản trị. Vui lòng thử lại.',
  },
} as const;
