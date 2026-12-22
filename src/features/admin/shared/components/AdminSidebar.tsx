'use client';

import Link from 'next/link';
import * as nextNav from 'next/navigation';
import { BrandLogo } from '@/components/brand/BrandLogo';
import AdminLogoutButton from '@/features/admin/auth/AdminLogoutButton';
import type { AdministrationRole } from '@/features/auth/session/authSession';
import { ROUTES } from '@/lib/routes';

interface AdminSidebarProps {
  role: AdministrationRole;
  collapsed: boolean;
  onToggleCollapse: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

interface NavItem {
  href: string;
  label: string;
  icon: string;
  badge?: string;
}

interface NavSection {
  title: string;
  items: NavItem[];
}

function useSafePathname(): string {
  try {
    if (typeof nextNav.usePathname === 'function') {
      return nextNav.usePathname() || '/admin';
    }
  } catch {
    // outside router context or mock
  }
  return '/admin';
}

export function AdminSidebar({
  role,
  collapsed,
  onToggleCollapse,
  mobileOpen,
  onCloseMobile,
}: AdminSidebarProps) {
  const pathname = useSafePathname();
  const isStaff = role === 'Staff';

  // Navigation schema based on Table 3 and Approved Batch E0 IA
  const staffSections: NavSection[] = [
    {
      title: 'Tổng quan',
      items: [
        { href: ROUTES.admin.staffDashboard, label: 'Vận hành nhân viên', icon: 'dashboard' },
        { href: ROUTES.admin.messages, label: 'Tin nhắn', icon: 'forum' },
      ],
    },
    {
      title: 'Hàng đợi vận hành',
      items: [
        { href: ROUTES.admin.staffPostTripComplaints, label: 'Khiếu nại sau tour', icon: 'support_agent' },
        { href: ROUTES.admin.tourOperatorApplications, label: 'Hồ sơ nhà điều hành', icon: 'assignment_ind' },
        { href: ROUTES.admin.tourReviews, label: 'Kiểm duyệt tour', icon: 'rate_review' },
        { href: ROUTES.admin.tourMarketPrices, label: 'So sánh giá tour', icon: 'compare_arrows' },
        { href: ROUTES.admin.createServiceProvider, label: 'Tạo nhà cung cấp dịch vụ', icon: 'person_add' },
        { href: ROUTES.admin.tourCommissionStatements, label: 'Đối soát hoa hồng TO', icon: 'receipt_long' },
        { href: ROUTES.admin.commissionReconciliation, label: 'Đối soát hoa hồng', icon: 'account_balance_wallet' },
        { href: ROUTES.admin.serviceRefunds, label: 'Hoàn tiền dịch vụ', icon: 'currency_exchange' },
      ],
    },
    {
      title: 'Danh mục & bản đồ',
      items: [
        { href: ROUTES.admin.pois, label: 'Danh mục địa điểm', icon: 'location_on' },
        { href: ROUTES.admin.createPoi, label: 'Tạo địa điểm', icon: 'add_location_alt' },
        { href: ROUTES.admin.routesList, label: 'Tuyến đường & mạng lưới', icon: 'alt_route' },
      ],
    },
    {
      title: 'Hoạt động & nội dung',
      items: [
        { href: ROUTES.admin.activeTrips, label: 'Chuyến đi đang hoạt động', icon: 'commute' },
        { href: ROUTES.admin.users, label: 'Danh sách người dùng', icon: 'group' },
        { href: ROUTES.admin.landingContent, label: 'Nội dung trang chủ', icon: 'web' },
      ],
    },
  ];

  const adminSections: NavSection[] = [
    {
      title: 'Tổng quan hệ thống',
      items: [
        { href: ROUTES.admin.dashboard, label: 'Trung tâm điều khiển', icon: 'admin_panel_settings' },
        { href: ROUTES.admin.messages, label: 'Tin nhắn', icon: 'forum' },
      ],
    },
    {
      title: 'Quản trị & tài chính',
      items: [
        { href: ROUTES.admin.operatorPaymentChannels, label: 'Kênh thanh toán TO', icon: 'account_balance' },
        { href: ROUTES.admin.users, label: 'Quản trị người dùng', icon: 'manage_accounts' },
        { href: ROUTES.admin.reports, label: 'Báo cáo thống kê', icon: 'analytics' },
        { href: ROUTES.admin.tourCommissionStatements, label: 'Đối soát hoa hồng TO', icon: 'receipt_long' },
        { href: ROUTES.admin.directRefundDisputes, label: 'Tranh chấp hoàn tiền trực tiếp', icon: 'gavel' },
      ],
    },
    {
      title: 'Danh mục & kiểm duyệt',
      items: [
        { href: ROUTES.admin.pois, label: 'Dữ liệu địa điểm', icon: 'location_on' },
        { href: ROUTES.admin.tourMarketPrices, label: 'So sánh giá tour', icon: 'compare_arrows' },
      ],
    },
    {
      title: 'Bảo mật & hệ thống',
      items: [
        { href: ROUTES.admin.contractTemplates, label: 'Mẫu hợp đồng', icon: 'description' },
        { href: ROUTES.admin.auditLogs, label: 'Nhật ký kiểm tra', icon: 'history_edu' },
      ],
    },
  ];

  const sections = isStaff ? staffSections : adminSections;
  const allItemHrefs = sections.flatMap((s) => s.items.map((i) => i.href));

  const renderNav = (isMobile = false) => {
    const isCollapsedDesktop = collapsed && !isMobile;

    return (
      <div className="flex h-full flex-col overflow-hidden bg-[#1C2928] text-[#F7F5EF]">
        {/* Brand Header */}
        <div
          className={`flex h-16 shrink-0 items-center border-b border-[#103B39] ${
            isCollapsedDesktop
              ? 'justify-center px-2'
              : isMobile
                ? 'justify-between gap-2 px-4'
                : 'justify-start px-5'
          }`}
        >
          <Link
            href={isStaff ? ROUTES.admin.staffDashboard : ROUTES.admin.dashboard}
            className={`flex min-w-0 items-center gap-2 rounded-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#5B6E69] ${
              isCollapsedDesktop ? 'justify-center' : ''
            }`}
            aria-label="Trang chủ quản trị TripMate"
            title={isCollapsedDesktop ? 'Quản trị TripMate' : undefined}
            onClick={isMobile ? onCloseMobile : undefined}
          >
            <BrandLogo
              context="main"
              inverse
              size={isCollapsedDesktop ? 18 : 20}
              variant={isCollapsedDesktop ? 'icon' : 'full'}
              labelClassName="text-lg leading-none"
            />
            {!isCollapsedDesktop && (
              <span className="inline-flex shrink-0 items-center rounded-md border border-[#5B6E69]/40 bg-[#174B4A] px-1.5 py-1 font-mono text-[10px] font-bold uppercase tracking-wider leading-none text-[#E8F0EA]">
                Quản trị
              </span>
            )}
          </Link>

          {isMobile && (
            <button
              type="button"
              onClick={onCloseMobile}
              aria-label="Đóng ngăn điều hướng"
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#103B39] text-[#F7F5EF] transition hover:bg-[#174B4A]"
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                close
              </span>
            </button>
          )}
        </div>

        {/* Navigation Sections */}
        <nav
          className="flex-1 overflow-y-auto overflow-x-hidden p-3 space-y-5 [scrollbar-width:thin] [scrollbar-color:#2D4A47_transparent]"
          aria-label={isMobile ? 'Điều hướng quản trị trên điện thoại' : 'Thanh điều hướng quản trị'}
        >
          {sections.map((section) => (
            <div key={section.title} className="space-y-1">
              {!isCollapsedDesktop && (
                <p className="px-3 pb-1 text-[10px] font-bold uppercase tracking-wider text-[#8FA8A0]">
                  {section.title}
                </p>
              )}
              <ul className="space-y-1">
                {section.items.map((item) => {
                  const isExact = pathname === item.href;
                  const isDashboard =
                    item.href === ROUTES.admin.dashboard ||
                    item.href === ROUTES.admin.staffDashboard;
                  const isPrefixMatch =
                    !isDashboard && Boolean(pathname?.startsWith(`${item.href}/`));
                  const hasMoreSpecificMatch =
                    isPrefixMatch &&
                    allItemHrefs.some(
                      (otherHref) =>
                        otherHref !== item.href &&
                        (pathname === otherHref || Boolean(pathname?.startsWith(`${otherHref}/`))) &&
                        otherHref.length > item.href.length,
                    );
                  const isActive = isExact || (isPrefixMatch && !hasMoreSpecificMatch);

                  return (
                    <li key={item.href}>
                      <Link
                        href={item.href}
                        onClick={isMobile ? onCloseMobile : undefined}
                        title={isCollapsedDesktop ? item.label : undefined}
                        className={`group relative flex items-center gap-3 rounded-xl px-3 py-2 text-xs font-medium transition-all ${
                          isActive
                            ? 'bg-[#174B4A] text-[#FFFFFF] font-semibold shadow-xs'
                            : 'text-[#C2D4CE] hover:bg-[#103B39] hover:text-[#FFFFFF]'
                        } ${isCollapsedDesktop ? 'justify-center' : ''}`}
                      >
                        {isActive && (
                          <span
                            className="absolute left-0 top-1/2 -translate-y-1/2 h-5 w-1 rounded-r-full bg-[#6EE7B7]"
                            aria-hidden="true"
                          />
                        )}
                        <span
                          className={`material-symbols-outlined text-[18px] transition-colors ${
                            isActive ? 'text-[#FFFFFF]' : 'text-[#8FA8A0] group-hover:text-[#FFFFFF]'
                          }`}
                          aria-hidden="true"
                        >
                          {item.icon}
                        </span>
                        {!isCollapsedDesktop && <span className="truncate">{item.label}</span>}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </nav>

        {/* Footer controls: Collapse, Security, Logout */}
        <div className="shrink-0 border-t border-[#103B39] p-3 space-y-2 bg-[#17221D]">
          <Link
            href={ROUTES.admin.accountSecurity}
            onClick={isMobile ? onCloseMobile : undefined}
            title={isCollapsedDesktop ? 'Bảo mật & mật khẩu' : undefined}
            className={`flex items-center gap-3 rounded-xl px-3 py-2 text-xs font-medium text-[#C2D4CE] hover:bg-[#103B39] hover:text-[#FFFFFF] transition ${
              isCollapsedDesktop ? 'justify-center' : ''
            }`}
          >
            <span className="material-symbols-outlined text-[18px] text-[#8FA8A0]" aria-hidden="true">
              lock_reset
            </span>
            {!isCollapsedDesktop && <span>Bảo mật & mật khẩu</span>}
          </Link>

          <div className={`flex items-center gap-2 ${isCollapsedDesktop ? 'justify-center flex-col' : 'justify-between'}`}>
            <div className={isCollapsedDesktop ? 'w-full flex justify-center' : ''}>
              <AdminLogoutButton />
            </div>

            {!isMobile && (
              <button
                type="button"
                onClick={onToggleCollapse}
                aria-label={collapsed ? 'Mở rộng thanh bên' : 'Thu gọn thanh bên'}
                className="hidden md:flex h-8 w-8 items-center justify-center rounded-lg border border-[#244744] bg-[#103B39] text-[#C2D4CE] hover:bg-[#174B4A] hover:text-[#FFFFFF] transition"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  {collapsed ? 'chevron_right' : 'chevron_left'}
                </span>
              </button>
            )}
          </div>
        </div>
      </div>
    );
  };

  return (
    <>
      {/* Desktop Sidebar */}
      <aside
        className={`hidden md:flex flex-col border-r border-[#103B39] transition-all duration-300 ease-in-out fixed inset-y-0 left-0 z-30 overflow-x-hidden ${
          collapsed ? 'w-[72px]' : 'w-[260px]'
        }`}
        aria-label="Thanh bên quản trị"
      >
        {renderNav(false)}
      </aside>

      {/* Mobile Drawer Backdrop */}
      {mobileOpen && (
        <div
          role="presentation"
          onClick={onCloseMobile}
          className="fixed inset-0 z-40 bg-[rgba(28,41,35,0.6)] backdrop-blur-xs md:hidden transition-opacity"
        />
      )}

      {/* Mobile Off-canvas Drawer */}
      {mobileOpen && (
        <div
          className="fixed inset-y-0 left-0 z-50 w-[280px] bg-[#1C2928] shadow-2xl transition-transform duration-300 ease-in-out md:hidden translate-x-0"
          aria-label="Menu điều hướng trên điện thoại"
          role="dialog"
          aria-modal="true"
        >
          {renderNav(true)}
        </div>
      )}
    </>
  );
}
