/**
 * Common Vietnamese resource strings for the Tour Operator workspace.
 * Giao diện tiếng Việt theo yêu cầu thống nhất ngôn ngữ.
 */
export const operatorCommonEn = {
  navigation: {
    dashboard: 'Tổng quan',
    tours: 'Tour',
    coupons: 'Mã ưu đãi',
    bookings: 'Đơn đặt tour',
    revenue: 'Doanh thu',
    payouts: 'Đối soát',
    profile: 'Hồ sơ doanh nghiệp',
    settings: 'Cài đặt tài khoản',
    comingSoon: 'Sắp có',
    operationsSection: 'Quản lý vận hành',
    accountSection: 'Tài khoản đối tác',
    servicesSection: 'Dịch vụ & vận hành',
    defaultOperatorTitle: 'Đối tác lữ hành',
    verifiedPartnerBadge: 'Đối tác đã xác minh',
    featureInDevelopment: 'Tính năng này đang được phát triển',
    workspaceNavAria: 'Điều hướng khu vực đối tác',
    openMenuAria: 'Mở menu điều hướng',
    closeMenuAria: 'Đóng menu điều hướng',
    demoBadge: 'Bản thử',
  },
  logout: {
    button: 'Đăng xuất',
    confirmTitle: 'Xác nhận đăng xuất',
    confirmMessage: 'Bạn có chắc muốn đăng xuất khỏi TripMate?',
    cancelButton: 'Hủy',
    confirmButton: 'Đăng xuất',
    loading: 'Đang đăng xuất...',
    errorMessage: 'Không thể kết thúc phiên đăng nhập. Vui lòng thử lại.',
    dialogAriaTitle: 'Xác nhận đăng xuất',
    dialogAriaDesc: 'Bạn có chắc muốn đăng xuất khỏi TripMate?',
  },
  accessibility: {
    closeDialog: 'Đóng hộp thoại',
  },
} as const;

export type OperatorCommonResources = typeof operatorCommonEn;
