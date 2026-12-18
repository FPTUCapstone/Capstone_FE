'use client';

import Link from 'next/link';
import * as nextNav from 'next/navigation';
import type { AdministrationRole } from '@/features/auth/session/authSession';
import { ROUTES } from '@/lib/routes';

interface AdminBreadcrumbsProps {
  role?: AdministrationRole;
  className?: string;
}

const ROUTE_LABELS: Record<string, string> = {
  'operator-payment-channels': 'Kênh thanh toán TO',
  admin: 'Quản trị',
  staff: 'Vận hành nhân viên',
  messages: 'Tin nhắn',
  'post-trip-complaints': 'Khiếu nại sau tour',
  'tour-operator-applications': 'Hồ sơ nhà điều hành tour',
  tours: 'Tour',
  reviews: 'Hàng đợi kiểm duyệt',
  payouts: 'Hồ sơ thanh toán',
  'payout-settlements': 'Đối soát thanh toán',
  settlement: 'Đối soát',
  refunds: 'Hoàn tiền',
  'service-bookings': 'Đặt dịch vụ',
  escalated: 'Hoàn tiền cần xử lý nâng cao',
  'refund-reconciliation': 'Đối soát hoàn tiền',
  bookings: 'Đặt chỗ trên nền tảng',
  'commercial-settlements': 'Đối soát thương mại',
  reconciliation: 'Đối soát hoa hồng',
  'service-providers': 'Nhà cung cấp dịch vụ',
  'create-staff': 'Tạo nhân viên',
  catalogue: 'Danh mục',
  'points-of-interest': 'Địa điểm tham quan',
  new: 'Tạo mới',
  edit: 'Chỉnh sửa',
  routes: 'Tuyến đường & mạng lưới',
  create: 'Tạo mới',
  trips: 'Chuyến đi',
  active: 'Chuyến đi đang hoạt động',
  users: 'Tài khoản người dùng',
  'landing-content': 'Nội dung trang chủ',
  'contract-templates': 'Mẫu hợp đồng',
  settings: 'Cài đặt',
  'algorithm-parameters': 'Cấu hình thuật toán',
  'audit-logs': 'Nhật ký kiểm tra',
  reports: 'Báo cáo thống kê',
  account: 'Tài khoản',
  security: 'Cài đặt bảo mật',
};

function useSafePathname(): string {
  try {
    if (typeof nextNav.usePathname === 'function') {
      return nextNav.usePathname() || '/admin';
    }
  } catch {
    // outside router or incomplete mock
  }
  return '/admin';
}

export function AdminBreadcrumbs({ role = 'Administrator', className = '' }: AdminBreadcrumbsProps) {
  const pathname = useSafePathname();
  const segments = pathname.split('/').filter(Boolean);
  const routeWorkspace = segments[0] === 'admin' && segments[1] === 'routes';

  const homeHref = role === 'Staff' ? ROUTES.admin.staffDashboard : ROUTES.admin.dashboard;
  const homeLabel = role === 'Staff' ? 'Không gian nhân viên' : 'Không gian quản trị';

  const crumbs = [];
  let currentPath = '';

  for (let i = 0; i < segments.length; i++) {
    const segment = segments[i];
    currentPath += `/${segment}`;

    if (segment === 'admin') {
      crumbs.push({
        href: homeHref,
        label: homeLabel,
        isCurrent: i === segments.length - 1 || (segments.length === 2 && segments[1] === 'staff'),
      });
      continue;
    }

    if (segment === 'staff' && crumbs.length > 0) {
      continue;
    }

    const label = ROUTE_LABELS[segment] || (segment.length > 10 ? `${segment.slice(0, 8)}…` : segment);
    const isCurrent = i === segments.length - 1;

    crumbs.push({
      href: currentPath,
      label,
      isCurrent,
    });
  }

  if (crumbs.length <= 1) {
    return (
      <nav aria-label="Đường dẫn" className={`flex items-center text-xs text-[#5B6E69] ${className}`}>
        <span className="font-semibold text-[#1C2928]">{homeLabel}</span>
      </nav>
    );
  }

  return (
    <nav aria-label="Đường dẫn" className={`flex items-center text-xs text-[#5B6E69] ${className}`}>
      <ol className="flex items-center gap-1.5 flex-wrap">
        {crumbs.map((crumb, idx) => (
          <li key={crumb.href + idx} className={`${routeWorkspace && !crumb.isCurrent ? 'hidden lg:inline-flex' : 'inline-flex'} items-center gap-1.5`}>
            {idx > 0 && (
              <span className="material-symbols-outlined text-[12px] text-[#5B6E69]" aria-hidden="true">
                chevron_right
              </span>
            )}
            {crumb.isCurrent ? (
              <span
                className="font-semibold text-[#1C2928]"
                aria-current="page"
              >
                {crumb.label}
              </span>
            ) : crumb.href === '/admin/service-bookings' ? (
              <span>{crumb.label}</span>
            ) : (
              <Link
                href={crumb.href}
                className="text-[#5B6E69] hover:text-[#174B4A] transition-colors"
              >
                {crumb.label}
              </Link>
            )}
          </li>
        ))}
      </ol>
    </nav>
  );
}
