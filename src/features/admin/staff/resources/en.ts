import { ROUTES } from '@/lib/routes';

export const adminStaffEn = {
  login: {
    backLabel: 'Return to TripMate',
    eyebrow: 'TripMate Administration',
    title: 'Administration Sign In',
    description:
      'Authenticate with an authorized Administrator or Staff account to access the administration workspace.',
    emailLabel: 'Email Address',
    emailPlaceholder: 'staff@tripmate.com',
    passwordLabel: 'Password',
    passwordPlaceholder: 'Enter your password',
    forgotPassword: 'Forgot Password',
    submitButton: 'Sign In',
    footerNote:
      'Sign in with an active Administrator or Staff account. You will be asked to sign in again when your session expires.',
    invalidEmailError: 'Enter a valid email address.',
    requiredFieldError: 'Trường này là bắt buộc.',
    unavailableError: 'Sign in is temporarily unavailable. Please try again.',
    connectionError: 'Unable to connect. Please check your connection and try again.',
    logoutError: 'Unable to sign out of the administration workspace. Please try again.',
  },
  navigation: {
    brandAriaLabel: 'TripMate Administration Workspace',
    navAriaLabel: 'Administration navigation',
    adminDashboard: 'System Overview',
    staffDashboard: 'Staff Workspace',
    tourReviews: 'Tour Reviews',
    createPoi: 'Danh mục điểm tham quan',
    statisticalReports: 'Statistical Reports',
    algorithmSettings: 'Algorithm Settings',
    auditLogs: 'Audit Logs',
    securityLabel: 'Security',
    securityTitle: 'Change administration account password',
    roleBadgeAdmin: 'Administrator',
    roleBadgeStaff: 'Staff',
  },
  accessDenied: {
    eyebrow: 'Restricted Administration Module',
    title: 'Administrator Access Required',
    description:
      'Your Staff account does not have permission to view this system governance module. Please return to the Staff Operations Dashboard to continue your work.',
    returnToStaffButton: 'Return to Staff Workspace',
    returnToAdminSignInButton: 'Switch Administration Account',
  },
  staffAccessDenied: {
    eyebrow: 'Restricted Staff Module',
    title: 'Staff Access Required',
    description:
      'This operational module is reserved for Staff accounts. Please return to System Overview or sign in with a Staff account to continue.',
    poiDescription:
      'Creating Points of Interest is reserved for Staff accounts. Administrator accounts cannot create POIs.',
    returnToAdminButton: 'Return to System Overview',
    returnToAdminSignInButton: 'Switch Administration Account',
  },
  eitherAccessDenied: {
    eyebrow: 'Restricted Administration Module',
    title: 'Staff or Administrator Access Required',
    description:
      'This module is reserved for Staff and Administrator accounts. Please sign in with an administration account to continue.',
    returnToAdminSignInButton: 'Go to Administration Sign In',
  },
  staffDashboard: {
    eyebrow: 'Không gian vận hành',
    title: 'Tổng quan vận hành',
    subtitle:
      'Xét duyệt đối tác, kiểm duyệt tour, quản lý danh mục và hỗ trợ du khách trên TripMate.',
    roleBadge: 'Nhân viên',
    securityActionLabel: 'Bảo mật tài khoản',
    availableSectionTitle: 'Chức năng đang hoạt động',
    availableSectionSubtitle: 'Mở các màn hình nghiệp vụ dành cho nhân viên.',
    modules: [
      {
        id: 'account-security',
        title: 'Bảo mật tài khoản quản trị',
        category: 'Quản lý tài khoản',
        description:
          'Quản lý thông tin đăng nhập và xem yêu cầu bảo mật mật khẩu.',
        href: '/admin/account/security',
        actionLabel: 'Mở cài đặt bảo mật',
      },
      {
        id: 'tour-package-moderation',
        title: 'Kiểm duyệt gói tour',
        category: 'Nội dung và chất lượng đối tác',
        description: 'Xem gói tour đã gửi, kiểm tra lịch trình và ghi nhận quyết định kiểm duyệt.',
        href: ROUTES.admin.tourReviews,
        actionLabel: 'Mở danh sách kiểm duyệt',
      },
      {
        id: 'operator-application-review',
        title: 'Xét duyệt hồ sơ điều hành tour',
        category: 'Tiếp nhận đối tác',
        description: 'Xem và xét duyệt hồ sơ đăng ký của đơn vị điều hành tour.',
        href: ROUTES.admin.tourOperatorApplications,
        actionLabel: 'Mở danh sách hồ sơ',
      },
      {
        id: 'poi-catalog-operations',
        title: 'Quản lý điểm tham quan',
        category: 'Danh mục và dữ liệu bản đồ',
        description:
          'Tạo điểm tham quan và thiết lập tọa độ, giờ mở cửa, thông tin ghé thăm.',
        href: '/admin/catalogue/points-of-interest/new',
        actionLabel: 'Mở trang tạo điểm tham quan',
      },
      {
        id: 'user-account-management',
        title: 'Quản lý tài khoản người dùng',
        category: 'Quản lý tài khoản',
        description: 'Tìm kiếm và xem thông tin tài khoản người dùng.',
        href: ROUTES.admin.users,
        actionLabel: 'Mở danh sách người dùng',
      },
      {
        id: 'route-segment-maintenance',
        title: 'Quản lý tuyến và đoạn đường',
        category: 'Danh mục và dữ liệu bản đồ',
        description: 'Xem và quản lý các tuyến đường trong danh mục bản đồ.',
        href: ROUTES.admin.routesList,
        actionLabel: 'Mở danh mục tuyến đường',
      },
      {
        id: 'active-trip-monitoring',
        title: 'Theo dõi chuyến đi đang diễn ra',
        category: 'Vận hành trực tiếp',
        description: 'Theo dõi chuyến đi đang diễn ra và xem các cảnh báo hiện có.',
        href: ROUTES.admin.activeTrips,
        actionLabel: 'Mở danh sách chuyến đi',
      },
      {
        id: 'platform-booking-oversight',
        title: 'Quản lý đặt chỗ và hoàn tiền',
        category: 'Vận hành thương mại',
        description:
          'Xem đơn đặt tour trên nền tảng và kiểm tra trạng thái đặt chỗ, thanh toán.',
        href: '/admin/bookings',
        actionLabel: 'Mở danh sách đặt chỗ',
      },
      {
        id: 'refund-return-reconciliation',
        title: 'Đối soát tiền hoàn trả',
        category: 'Vận hành thương mại',
        description:
          'Xác nhận khoản hoàn trả do đơn vị điều hành tour báo cáo đã vào tài khoản TripMate.',
        href: '/admin/refund-reconciliation',
        actionLabel: 'Mở danh sách đối soát',
      },
      {
        id: 'landing-content-management',
        title: 'Quản lý nội dung trang chủ',
        category: 'Nội dung quảng bá',
        description: 'Quản lý nội dung giới thiệu và các điểm đến nổi bật trên trang chủ.',
        href: ROUTES.admin.landingContent,
        actionLabel: 'Mở nội dung trang chủ',
      },
    ],
  },
} as const;
