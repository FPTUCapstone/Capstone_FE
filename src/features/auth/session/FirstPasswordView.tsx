'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { ChangePasswordForm } from '@/features/account/security/ChangePasswordForm';
import { createWebChangePasswordCapability } from '@/features/account/security/webChangePasswordCapability';
import { createAdminChangePasswordCapability } from '@/features/admin/account/adminChangePasswordCapability';
import { signOutAdminSession } from '@/features/admin/auth/services/adminSessionClient';
import { webLogout } from '@/lib/authApi';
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
        router.replace('/admin/login');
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
      router.replace('/sign-in');
      router.refresh();
    }
  }
  function success() {
    if (administration) { router.replace(destination); router.refresh(); return; }
    const context = AuthStorage.getContext();
    if (!context || context.mustChangePassword) { setMessage('Chưa xác nhận được việc đổi mật khẩu. Vui lòng đăng xuất rồi đăng nhập lại.'); return; }
    router.replace(signInDestination(context) ?? '/sign-in');
    router.refresh();
  }
  return <main className="mx-auto max-w-xl space-y-5 px-4 py-10">
    <p className="text-sm text-[#5B6E69]">Vui lòng đổi mật khẩu tạm thời để tiếp tục.</p>
    {message && <p role="alert" className="text-sm text-red-700">{message}</p>}
    <ChangePasswordForm capability={capability} onSuccess={success} onSessionExpired={() => router.replace(administration ? '/admin/login' : '/sign-in')} />
    <button type="button" onClick={logout} disabled={loggingOut} className="min-h-11 rounded-lg border border-[#DCE2DD] px-4 text-sm font-semibold">{loggingOut ? 'Đang đăng xuất…' : 'Đăng xuất'}</button>
  </main>;
}

export function WebFirstPasswordPage() {
  const { status, context } = useWebSession();
  if (status === 'restoring') return <p role="status" className="p-8">Đang khôi phục phiên làm việc…</p>;
  if (!context) return <p className="p-8">Phiên đăng nhập đã hết hạn. <a href="/sign-in">Đăng nhập lại</a></p>;
  return <FirstPasswordView />;
}
