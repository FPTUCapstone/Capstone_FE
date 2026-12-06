/**
 * Common resource strings for the Traveler Account workspace (Vietnamese UI copy).
 * Report 3 SRS V2 CR-09 keeps copy in resource files; product UI language is Vietnamese.
 */
export const accountCommonEn = {
  navigation: {
    workspaceNavAria: 'Điều hướng tài khoản',
    tabs: {
      profile: 'Hồ sơ cá nhân',
      preferences: 'Sở thích du lịch',
      favorites: 'Địa điểm yêu thích',
      security: 'Bảo mật & mật khẩu',
      trips: 'Chuyến đi của tôi',
      complaints: 'Khiếu nại của tôi',
    },
  },
} as const;

export type AccountCommonResources = typeof accountCommonEn;
