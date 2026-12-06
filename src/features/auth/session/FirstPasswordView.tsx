'use client';

import Link from 'next/link';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { BrandLogo } from '@/components/brand/BrandLogo';
import { ChangePasswordForm } from '@/features/account/security/ChangePasswordForm';
import { createWebChangePasswordCapability } from '@/features/account/security/webChangePasswordCapability';
import { createAdminChangePasswordCapability } from '@/features/admin/account/adminChangePasswordCapability';
import { signOutAdminSession } from '@/features/admin/auth/services/adminSessionClient';
import { webLogout } from '@/lib/authApi';
import { ROUTES } from '@/lib/routes';
import { AuthStorage } from './authSession';
import { useWebSession } from './useWebSession';
import { signInDestination } from '../routing/signInDestination';

export function FirstPasswordView({ administration = false, destination = '/admin/staff' }: { administration?: boolean; destination?: string }) {
  const router = useRouter();
  const [message, setMessage] = useState('');
  const [loggingOut, setLoggingOut] = useState(false);
  const capability = administration ? createAdminChangePasswordCapability() : createWebChangePasswordCapability();
  async function logout() {
    setLoggingOut(true);
    if (administration) {
      try {
        await signOutAdminSession();
        AuthStorage.clear();
        router.replace(ROUTES.admin.login);
        router.refresh();
      } catch { setMessage('Không thể đăng xuất. Vui lòng thử lại.'); setLoggingOut(false); }
      return;
    }
    try {
      await webLogout();
    } catch {
      // BR-13: always clear local session even if server-side sign-out fails.
    } finally {
      AuthStorage.clear();
      setLoggingOut(false);
      router.replace(ROUTES.signIn);
      router.refresh();
    }
  }
  function success() {
    if (administration) { router.replace(destination); router.refresh(); return; }
    const context = AuthStorage.getContext();
    if (!context || context.mustChangePassword) { setMessage('Chưa xác nhận được việc đổi mật khẩu. Vui lòng đăng xuất rồi đăng nhập lại.'); return; }
    router.replace(signInDestination(context) ?? ROUTES.signIn);
    router.refresh();
  }
  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-[#F7F5EF] px-4 py-10 text-[#1C2928]">
      <div className="w-full max-w-xl space-y-6">
        <div className="flex flex-col items-center gap-3 text-center">
          <Link href={ROUTES.home} aria-label="Về trang chủ TripMate">
            <BrandLogo size={26} />
          </Link>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#C3DDD3] bg-[#E8F0EA] px-3 py-1 text-xs font-bold text-[#174B4A]">
            <svg className="h-3.5 w-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <rect x="3" y="11" width="18" height="11" rx="2" />
              <path d="M7 11V7a5 5 0 0 1 10 0v4" />
            </svg>
            {administration ? 'Thiết lập mật khẩu quản trị' : 'Thiết lập mật khẩu lần đầu'}
          </span>
        </div>

        <section className="space-y-5 rounded-2xl border border-[#DCE2DD] bg-white p-6 shadow-soft sm:p-8">
          <div className="space-y-1.5">
            <h1 className="text-2xl font-extrabold tracking-tight text-[#1C2928]">
              Đổi mật khẩu tạm thời
            </h1>
            <p className="text-sm leading-relaxed text-[#5B6E69]">
              Vui lòng đổi mật khẩu tạm thời để tiếp tục.
            </p>
          </div>

          {message && (
            <div role="alert" className="rounded-xl border border-[#F5C2C7] bg-[#FDECEF] px-4 py-3 text-sm font-medium text-[#8C1030]">
              {message}
            </div>
          )}

          <ChangePasswordForm
            capability={capability}
            onSuccess={success}
            onSessionExpired={() => router.replace(administration ? ROUTES.admin.login : ROUTES.signIn)}
          />

          <div className="flex items-center justify-between border-t border-[#DCE2DD] pt-4">
            <span className="text-xs text-[#5B6E69]">Muốn sử dụng tài khoản khác?</span>
            <button
              type="button"
              onClick={logout}
              disabled={loggingOut}
              className="inline-flex min-h-11 cursor-pointer items-center gap-2 whitespace-nowrap rounded-xl border border-[#DCE2DD] bg-white px-4 py-2 text-sm font-semibold text-[#1C2928] transition hover:bg-[#F7F5EF] disabled:cursor-not-allowed disabled:opacity-60"
            >
              <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
                <polyline points="16 17 21 12 16 7" />
                <line x1="21" y1="12" x2="9" y2="12" />
              </svg>
              {loggingOut ? 'Đang đăng xuất…' : 'Đăng xuất'}
            </button>
          </div>
        </section>

        <p className="text-center text-xs text-[#5B6E69]">
          © 2026 TripMate — Bảo mật tài khoản của bạn luôn được ưu tiên.
        </p>
      </div>
    </main>
  );
}

export function WebFirstPasswordPage() {
  const { status, context } = useWebSession();
  if (status === 'restoring') {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#F7F5EF] px-4 py-12 text-[#1C2928]">
        <div role="status" className="flex flex-col items-center gap-4 rounded-2xl border border-[#DCE2DD] bg-white px-8 py-10 text-center shadow-soft">
          <BrandLogo size={24} />
          <div className="h-8 w-8 animate-spin rounded-full border-3 border-[#174B4A] border-t-transparent" aria-hidden="true" />
          <p className="text-sm font-semibold text-[#5B6E69]">Đang khôi phục phiên làm việc…</p>
        </div>
      </main>
    );
  }
  if (!context) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#F7F5EF] px-4 py-12 text-[#1C2928]">
        <div className="w-full max-w-md space-y-6 rounded-2xl border border-[#DCE2DD] bg-white p-7 text-center shadow-soft sm:p-8">
          <div className="flex justify-center">
            <BrandLogo size={24} />
          </div>
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#FEF3E2] text-[#D97706]">
            <svg className="h-7 w-7" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <circle cx="12" cy="12" r="9" />
              <polyline points="12 7 12 12 15.5 14" />
            </svg>
          </div>
          <div className="space-y-2">
            <h1 className="text-xl font-extrabold tracking-tight text-[#1C2928]">
              Phiên đăng nhập đã hết hạn
            </h1>
            <p className="text-sm leading-relaxed text-[#5B6E69]">
              Vui lòng đăng nhập lại bằng mật khẩu tạm thời để thiết lập mật khẩu mới cho tài khoản của bạn.
            </p>
          </div>
          <div className="flex flex-col gap-2.5 pt-1 sm:flex-row sm:justify-center">
            <Link
              href={ROUTES.signIn}
              className="inline-flex min-h-11 items-center justify-center gap-2 whitespace-nowrap rounded-xl bg-[#174B4A] px-5 py-2.5 text-sm font-bold text-white shadow-xs transition hover:bg-[#103B39]"
            >
              <span>Đăng nhập lại</span>
              <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <line x1="5" y1="12" x2="19" y2="12" />
                <polyline points="12 5 19 12 12 19" />
              </svg>
            </Link>
            <Link
              href={ROUTES.home}
              className="inline-flex min-h-11 items-center justify-center whitespace-nowrap rounded-xl border border-[#DCE2DD] bg-white px-5 py-2.5 text-sm font-semibold text-[#1C2928] transition hover:bg-[#F7F5EF]"
            >
              Về trang chủ
            </Link>
          </div>
        </div>
      </main>
    );
  }
  return <FirstPasswordView />;
}
