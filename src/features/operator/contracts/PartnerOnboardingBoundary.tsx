'use client';

import { useEffect, type ReactNode } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { useWebSession } from '@/features/auth/session/useWebSession';
import { ROUTES } from '@/lib/routes';

/** Covers old workspace routes as well as new pages; backend authorization remains authoritative. */
export function PartnerOnboardingBoundary({ children }: { children: ReactNode }) {
  const { status, context } = useWebSession();
  const pathname = usePathname();
  const router = useRouter();
  let destination: string | null = null;
  if (status !== 'restoring' && context?.role === 'TourOperator' && context.onboardingState !== undefined && context.onboardingState !== 'Active') {
    if (context.onboardingState === 'AwaitingSignature') destination = pathname === ROUTES.partner.contract ? null : ROUTES.partner.contract;
    else {
      const permitted = pathname === ROUTES.partner.application || (context.onboardingState === 'Rejected' && pathname === ROUTES.partner.resubmitApplication);
      destination = permitted ? null : ROUTES.partner.application;
    }
  }
  useEffect(() => { if (destination) router.replace(destination); }, [destination, router]);
  if (status === 'restoring' || destination) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#F7F5EF] px-4 py-12 text-[#1C2928]">
        <div role="status" className="flex flex-col items-center gap-3 rounded-2xl border border-[#DCE2DD] bg-white px-8 py-8 text-center shadow-soft">
          <div className="h-8 w-8 animate-spin rounded-full border-3 border-[#174B4A] border-t-transparent" aria-hidden="true" />
          <p className="text-sm font-semibold text-[#5B6E69]">Đang kiểm tra quyền truy cập…</p>
        </div>
      </main>
    );
  }
  return <>{children}</>;
}
