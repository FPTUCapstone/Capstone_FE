'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';

import { ChangePasswordForm } from '@/features/account/security/ChangePasswordForm';
import { createWebChangePasswordCapability } from '@/features/account/security/webChangePasswordCapability';
import { useWebSession } from '@/features/auth/session/useWebSession';
import { PageContentContainer } from '@/features/operator/common/components/PageContentContainer';
import { PartnerWorkspaceLayout } from '@/features/operator/common/components/PartnerWorkspaceLayout';
import { ROUTES } from '@/lib/routes';

export default function PartnerSecurityPage() {
  const router = useRouter();
  const { status, context } = useWebSession();

  useEffect(() => {
    if (status === 'unauthenticated') {
      router.replace(`${ROUTES.signIn}?returnUrl=${encodeURIComponent(ROUTES.partner.security)}`);
    }
  }, [status, router]);

  if (status === 'restoring') {
    return (
      <PartnerWorkspaceLayout activeTab="security">
        <PageContentContainer>
          <div className="mx-auto max-w-3xl py-12 text-center text-sm text-[#5B6E69]" role="status">
            Đang tải thông tin tài khoản…
          </div>
        </PageContentContainer>
      </PartnerWorkspaceLayout>
    );
  }

  if (status !== 'authenticated' || !context || context.role !== 'TourOperator') {
    return null;
  }

  return (
    <PartnerWorkspaceLayout
      activeTab="security"
      operatorName={context.fullName}
      breadcrumbs={[{ label: 'Đổi mật khẩu' }]}
    >
      <PageContentContainer>
        <div className="mx-auto max-w-3xl">
          <ChangePasswordForm
            capability={createWebChangePasswordCapability()}
            userDisplay={{
              name: context.fullName,
              email: context.email,
              role: context.role,
            }}
            onCancel={() => router.push(ROUTES.partner.dashboard)}
            onSessionExpired={() =>
              router.replace(`${ROUTES.signIn}?returnUrl=${encodeURIComponent(ROUTES.partner.security)}`)
            }
          />
        </div>
      </PageContentContainer>
    </PartnerWorkspaceLayout>
  );
}
