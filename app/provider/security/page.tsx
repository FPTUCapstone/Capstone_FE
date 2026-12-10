'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';

import { ChangePasswordForm } from '@/features/account/security/ChangePasswordForm';
import { createWebChangePasswordCapability } from '@/features/account/security/webChangePasswordCapability';
import { useWebSession } from '@/features/auth/session/useWebSession';
import { ROUTES } from '@/lib/routes';

export default function ProviderSecurityPage() {
  const router = useRouter();
  const { status, context } = useWebSession();

  useEffect(() => {
    if (status === 'unauthenticated') {
      router.replace(`${ROUTES.signIn}?returnUrl=${encodeURIComponent(ROUTES.provider.security)}`);
    }
  }, [status, router]);

  if (status === 'restoring') {
    return (
      <div className="mx-auto max-w-3xl py-12 text-center text-sm text-[#5B6E69]" role="status">
        Đang tải thông tin tài khoản…
      </div>
    );
  }

  if (status !== 'authenticated' || !context || context.role !== 'ServiceProvider') {
    return null;
  }

  return (
    <div className="mx-auto max-w-3xl py-4">
      <ChangePasswordForm
        capability={createWebChangePasswordCapability()}
        userDisplay={{
          name: context.fullName,
          email: context.email,
          role: context.role,
        }}
        onCancel={() => router.push(ROUTES.provider.bookings)}
        onSessionExpired={() =>
          router.replace(`${ROUTES.signIn}?returnUrl=${encodeURIComponent(ROUTES.provider.security)}`)
        }
      />
    </div>
  );
}
