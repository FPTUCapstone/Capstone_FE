import { ROUTES } from '@/lib/routes';

export type AdminModuleStatus = 'available' | 'pendingIntegration' | 'pendingSpecification';

export interface AdminDashboardModule {
  readonly id: string;
  readonly title: string;
  readonly category: string;
  readonly description: string;
  readonly icon: string;
  readonly status: AdminModuleStatus;
  readonly href?: string;
  readonly actionLabel?: string;
  readonly availabilityNote?: string;
}

/**
 * Administrator overview copy (CR-09: English, resource-backed).
 *
 * Only modules whose route exists on this branch carry an href. Modules delivered in
 * other open branches or still lacking a detailed specification render a truthful
 * pending state instead of a link or a synthetic metric.
 */
export const adminDashboardEn = {
  metadataTitle: 'Tổng quan quản trị',
  eyebrow: 'Không gian quản trị',
  title: 'Tổng quan quản trị',
  subtitle:
    'Truy cập các chức năng quản trị và xem trạng thái tích hợp.',
  modulesHeading: 'Chức năng quản trị',
  openModuleLabel: 'Mở chức năng',
  tabs: {
    overview: 'Tổng quan',
    analytics: 'Phân tích',
  },
  analyticsBadge: 'Mới',
  previewAnalyticsShow: 'Hiện bản xem trước phân tích nền tảng',
  previewAnalyticsHide: 'Ẩn bản xem trước phân tích nền tảng',
  statusLabels: {
    available: 'Sẵn sàng',
    pendingIntegration: 'Chờ tích hợp',
    pendingSpecification: 'Chờ đặc tả',
  } satisfies Record<AdminModuleStatus, string>,
  modules: [
    {
      id: 'user-governance',
      title: 'Quản lý người dùng',
      category: 'Tài khoản nội bộ',
      description:
        'Xem tài khoản người dùng và quản lý quyền truy cập nền tảng.',
      icon: 'manage_accounts',
      status: 'available',
      href: ROUTES.admin.users,
      actionLabel: 'Mở quản lý người dùng',
    },
    {
      id: 'audit-logs',
      title: 'Nhật ký hệ thống',
      category: 'Bảo mật và tuân thủ',
      description:
        'Tìm và xem chi tiết các sự kiện quản trị và hệ thống đã ghi nhận.',
      icon: 'manage_search',
      status: 'available',
      href: ROUTES.admin.auditLogs,
      actionLabel: 'Mở nhật ký hệ thống',
    },
    {
      id: 'statistical-reports',
      title: 'Báo cáo thống kê',
      category: 'Báo cáo',
      description: 'Tạo và xuất báo cáo thống kê toàn nền tảng.',
      icon: 'insights',
      status: 'available',
      href: ROUTES.admin.reports,
      actionLabel: 'Mở báo cáo thống kê',
    },
    {
      id: 'poi-master-data',
      title: 'Danh mục điểm tham quan',
      category: 'Danh mục và kiểm duyệt',
      description: 'Quản lý các điểm tham quan trên nền tảng.',
      icon: 'location_on',
      status: 'available',
      href: ROUTES.admin.pois,
      actionLabel: 'Mở danh mục điểm tham quan',
    },
  ] satisfies readonly AdminDashboardModule[],
} as const;
