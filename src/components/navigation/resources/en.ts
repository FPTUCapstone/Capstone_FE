/**
 * Shared resource strings for PublicNavigation. Product UI is Vietnamese, so this
 * catalogue carries the same copy as vi.ts.
 */
export const publicNavigationEn = {
  brandAria: 'Trang chủ TripMate',
  navAria: 'Điều hướng công khai',
  links: {
    explore: 'Khám phá',
    services: 'Dịch vụ',
    destinations: 'Điểm đến',
    smartItinerary: 'Lập lịch trình',
    myItineraries: 'Lịch trình của tôi',
    weatherForecast: 'Dự báo thời tiết',
    weatherRerouting: 'Cứu nguy thời tiết',
    localTours: 'Tour du lịch',
    forPartners: 'Dành cho đối tác',
  },
  account: {
    profileAria: 'Tài khoản và hồ sơ',
    restoringAria: 'Đang khôi phục phiên làm việc',
    restoringSrText: 'Đang khôi phục phiên làm việc…',
    register: 'Đăng ký',
    signIn: 'Đăng nhập',
    partnerWorkspace: 'Quản lý đối tác',
    partnerProfile: 'Hồ sơ doanh nghiệp',
    partnerApplication: 'Hồ sơ đối tác',
    partnerContract: 'Ký hợp đồng đối tác',
    partnerMenuAria: 'Menu tài khoản đối tác',
    logOut: 'Đăng xuất',
    operatorRoleBadge: 'Đối tác',
    adminRoleBadge: 'Quản trị',
    staffRoleBadge: 'Nhân viên',
    providerRoleBadge: 'Dịch vụ',
  },
  drawer: {
    openAria: 'Mở menu điều hướng',
    closeAria: 'Đóng menu',
    title: 'Menu',
    navAria: 'Menu điều hướng di động',
    poisDesc: 'Kho danh thắng & toạ độ danh lam',
    servicesDesc: 'Lưu trú, ẩm thực & tiện ích địa phương',
    planDesc: 'Tối ưu nhịp sinh học & lịch trình',
    toursDesc: 'Trải nghiệm có kiểm duyệt & bảo chứng',
    weatherForecastDesc: 'Theo dõi thời tiết theo giờ & 5 ngày tới',
    weatherDesc: 'Cứu nguy lộ trình khi mưa bão',
    destinationsDesc: 'Khám phá Đà Nẵng, Hội An, Huế',
    myItinerariesDesc: 'Hành trình đã lưu',
    partnerDesc: 'Cổng đăng ký & Quản trị đối tác',
  },
} as const;

export type PublicNavigationResources = typeof publicNavigationEn;
