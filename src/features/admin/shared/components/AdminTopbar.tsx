'use client';

import Link from 'next/link';
import AdminLogoutButton from '@/features/admin/auth/AdminLogoutButton';
import { WorkspaceNotificationBell } from '@/features/notifications/WorkspaceNotificationBell';
import type { AdministrationRole } from '@/features/auth/session/authSession';
import { ROUTES } from '@/lib/routes';
import { AdminBreadcrumbs } from './AdminBreadcrumbs';
import { AdminRoleBadge } from './AdminRoleBadge';

interface AdminTopbarProps {
  role: AdministrationRole;
  notificationSessionKey?: number;
  onOpenMobileSidebar: () => void;
}

export function AdminTopbar({ role, notificationSessionKey, onOpenMobileSidebar }: AdminTopbarProps) {
  return (
    <header className="sticky top-0 z-20 flex h-16 w-full items-center justify-between border-b border-[#DCE2DD] bg-[#FFFFFF]/90 px-4 sm:px-6 md:px-8 backdrop-blur-md">
      <div className="flex items-center gap-3">
        {/* Mobile menu trigger */}
        <button
          type="button"
          onClick={onOpenMobileSidebar}
          aria-label="Mở ngăn điều hướng"
          className="flex h-9 w-9 items-center justify-center rounded-lg border border-[#DCE2DD] bg-[#F7F5EF] text-[#1C2928] hover:bg-[#E8F0EA] md:hidden transition"
        >
          <span className="material-symbols-outlined text-[20px]">menu</span>
        </button>

        {/* Dynamic Breadcrumbs */}
        <AdminBreadcrumbs role={role} />
      </div>

      <div className="flex items-center gap-3">
        {/* Contextual Role Badge */}
        <AdminRoleBadge role={role} size="sm" />
        <Link
          href={ROUTES.admin.messages}
          className="inline-flex items-center gap-1.5 rounded-lg border border-[#DCE2DD] bg-[#FFFFFF] px-2.5 py-1.5 text-xs font-semibold text-[#1C2928] hover:bg-[#F7F5EF] hover:border-[#5B6E69] transition"
          aria-label="Tin nhắn"
          title="Tin nhắn"
        >
          <span className="material-symbols-outlined text-[16px] text-[#174B4A]" aria-hidden="true">
            forum
          </span>
          <span className="hidden lg:inline">Tin nhắn</span>
        </Link>
        {notificationSessionKey !== undefined && (
          <WorkspaceNotificationBell key={notificationSessionKey} role={role} consoleSessionKey={notificationSessionKey} />
        )}

        {/* Quick Security Settings link */}
        <Link
          href={ROUTES.admin.accountSecurity}
          className="hidden sm:inline-flex items-center gap-1.5 rounded-lg border border-[#DCE2DD] bg-[#FFFFFF] px-2.5 py-1.5 text-xs font-semibold text-[#1C2928] hover:bg-[#F7F5EF] hover:border-[#5B6E69] transition"
          title="Bảo mật tài khoản & mật khẩu"
        >
          <span className="material-symbols-outlined text-[16px] text-[#5B6E69]" aria-hidden="true">
            lock_reset
          </span>
          <span className="hidden lg:inline">Bảo mật</span>
        </Link>

        {/* Logout */}
        <div className="border-l border-[#DCE2DD] pl-3">
          <AdminLogoutButton />
        </div>
      </div>
    </header>
  );
}
