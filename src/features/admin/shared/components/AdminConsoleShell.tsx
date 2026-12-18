'use client';

import { useState, type ReactNode } from 'react';
import type { AdministrationRole } from '@/features/auth/session/authSession';
import { AdminSidebar } from './AdminSidebar';
import { AdminTopbar } from './AdminTopbar';

interface AdminConsoleShellProps {
  role: AdministrationRole;
  notificationSessionKey?: number;
  children: ReactNode;
}

export function AdminConsoleShell({ role, notificationSessionKey, children }: AdminConsoleShellProps) {
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <div className={`flex min-h-dvh bg-[#F7F5EF] text-[#1C2928] transition-[padding] duration-300 ease-in-out ${collapsed ? 'md:pl-[72px]' : 'md:pl-[260px]'}`}>
      {/* Role-Aware Collapsible Sidebar */}
      <AdminSidebar
        role={role}
        collapsed={collapsed}
        onToggleCollapse={() => setCollapsed((prev) => !prev)}
        mobileOpen={mobileOpen}
        onCloseMobile={() => setMobileOpen(false)}
      />

      {/* Main Workspace Column */}
      <div className="flex flex-1 flex-col min-w-0">
        {/* Dynamic Contextual Topbar */}
        <AdminTopbar
          role={role}
          notificationSessionKey={notificationSessionKey}
          onOpenMobileSidebar={() => setMobileOpen(true)}
        />

        {/* Content Canvas */}
        <main
          id="admin-main-canvas"
          className="flex-1 w-full max-w-[1440px] mx-auto p-4 sm:p-6 md:p-8"
        >
          {children}
        </main>
      </div>
    </div>
  );
}
