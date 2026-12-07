import Link from 'next/link';
import type { ReactNode } from 'react';
import { redirect } from 'next/navigation';
import { BrandLogo } from '@/components/brand/BrandLogo';
import { fetchBackend } from '@/lib/server/backend';
import { providerServerContext } from '@/features/hotel-service-provider/server/workflowProxy';
import { ProviderWorkspaceShell } from '@/features/hotel-service-provider/components/ProviderWorkspaceShell';
import { ROUTES } from '@/lib/routes';

async function loadProviderProfile(token: string): Promise<{ businessName?: string; category?: string }> {
  try {
    const response = await fetchBackend('/api/v1/provider/profile', {
      method: 'GET',
      headers: { Authorization: `Bearer ${token}` },
      cache: 'no-store',
    });
    if (!response.ok) return {};
    const data = await response.json().catch(() => null);
    if (!data || typeof data !== 'object') return {};
    return {
      businessName: typeof data.businessName === 'string' && data.businessName.trim() ? data.businessName.trim() : undefined,
      category: typeof data.category === 'string' && data.category.trim() ? data.category.trim() : undefined,
    };
  } catch {
    return {};
  }
}

function ProviderAccessFallback({
  tone,
  title,
  description,
  primaryHref,
  primaryLabel,
}: {
  tone: 'error' | 'warning';
  title: string;
  description: string;
  primaryHref: string;
  primaryLabel: string;
}) {
  const badgeTone =
    tone === 'error'
      ? 'bg-[#FDECEF] text-[#E02D4D]'
      : 'bg-[#FEF3E2] text-[#D97706]';

  return (
    <main className="flex min-h-screen items-center justify-center bg-[#F7F5EF] px-4 py-12 text-[#1C2928]">
      <section
        role="alert"
        className="w-full max-w-md space-y-6 rounded-3xl border border-[#DCE2DD] bg-white p-8 text-center shadow-soft"
      >
        <div className="flex justify-center">
          <BrandLogo size={24} />
        </div>
        <div className={`mx-auto flex h-14 w-14 items-center justify-center rounded-2xl ${badgeTone}`}>
          {tone === 'error' ? (
            <svg className="h-7 w-7" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <circle cx="12" cy="12" r="9" />
              <line x1="5.6" y1="5.6" x2="18.4" y2="18.4" />
            </svg>
          ) : (
            <svg className="h-7 w-7" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" />
              <line x1="12" y1="9" x2="12" y2="13" />
              <line x1="12" y1="17" x2="12.01" y2="17" />
            </svg>
          )}
        </div>
        <div className="space-y-2">
          <h1 className="text-xl font-extrabold tracking-tight text-[#1C2928]">{title}</h1>
          <p className="text-sm leading-relaxed text-[#5B6E69]">{description}</p>
        </div>
        <div className="flex flex-col gap-2.5 pt-1 sm:flex-row sm:justify-center">
          <Link
            href={primaryHref}
            className="inline-flex min-h-11 items-center justify-center gap-2 whitespace-nowrap rounded-xl bg-[#174B4A] px-5 py-2.5 text-sm font-bold text-white shadow-xs transition hover:bg-[#103B39]"
          >
            <span>{primaryLabel}</span>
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
      </section>
    </main>
  );
}

export default async function ProviderLayout({ children }: { children: ReactNode }) {
  let context;
  try { context = await providerServerContext(); }
  catch {
    return (
      <ProviderAccessFallback
        tone="warning"
        title="Dịch vụ xác thực đang tạm gián đoạn"
        description="Dịch vụ xác thực đang tạm gián đoạn. Vui lòng tải lại trang."
        primaryHref={ROUTES.provider.bookings}
        primaryLabel="Tải lại trang"
      />
    );
  }
  if (!context) redirect('/sign-in');
  if (context.role !== 'ServiceProvider') {
    return (
      <ProviderAccessFallback
        tone="error"
        title="Không có quyền truy cập"
        description="Không có quyền truy cập. Bạn cần tài khoản đối tác dịch vụ."
        primaryHref={ROUTES.signIn}
        primaryLabel="Đăng nhập tài khoản khác"
      />
    );
  }
  if (context.mustChangePassword) redirect('/first-password');
  const profile = await loadProviderProfile(context.token);
  return (
    <ProviderWorkspaceShell
      userName={context.fullName}
      userEmail={context.email}
      businessName={profile.businessName}
      providerCategory={profile.category}
    >
      {children}
    </ProviderWorkspaceShell>
  );
}
