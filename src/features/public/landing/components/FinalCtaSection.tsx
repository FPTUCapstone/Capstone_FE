'use client';

import Link from 'next/link';
import { BrandLogo } from '@/components/brand/BrandLogo';
import { ROUTES } from '@/lib/routes';
import {
  canAccessTravelerActions,
  getWorkspaceActionMeta,
} from '@/features/auth/routing/roleNavigation';
import { useAuthContext } from '@/features/auth/session/useAuthContext';

export function FinalCtaSection({ androidDownloadUrl = null }: { androidDownloadUrl?: string | null }) {
  const authContext = useAuthContext();
  const showPlanCta = canAccessTravelerActions(
    authContext ? 'authenticated' : 'unauthenticated',
    authContext,
  );
  const workspaceAction = authContext ? getWorkspaceActionMeta(authContext) : null;
  const webAction = showPlanCta ? { href: ROUTES.plan, label: 'Lập hành trình ngay' } : workspaceAction;

  return (
    <section id="android-download" aria-labelledby="android-download-title" className="relative isolate scroll-mt-20 overflow-hidden bg-brand-teal px-5 py-16 text-white sm:px-10 sm:py-24">
      <div
        className="pointer-events-none absolute inset-0 -z-10 bg-cover bg-center"
        style={{ backgroundImage: "linear-gradient(95deg, rgba(12,36,35,.96) 8%, rgba(16,59,57,.85) 64%, rgba(16,59,57,.74)), url('/images/landing/hero-danang-sontra.jpg')" }}
        aria-hidden="true"
      />
      <div className="mx-auto grid max-w-6xl items-center gap-9 lg:grid-cols-[1.35fr_1fr] lg:gap-20">
        <div>
          <h2 id="android-download-title" className="max-w-[17ch] text-balance font-[family-name:var(--font-bricolage)] text-4xl font-extrabold leading-[1.08] tracking-tight sm:text-5xl lg:text-6xl">
            Mang TripMate theo chuyến đi
          </h2>
          <p className="mt-5 max-w-md text-base leading-relaxed text-teal-50 sm:text-lg">
            Tìm tour, xem lịch trình và mở vé điện tử ngay trên điện thoại Android.
          </p>
          <div className="mt-6 flex flex-wrap gap-x-6 gap-y-1 text-sm font-semibold">
            {webAction && (
              <Link href={webAction.href} className="inline-flex min-h-11 items-center underline decoration-white/50 underline-offset-4 hover:decoration-white focus-visible:outline-2 focus-visible:outline-offset-4">
                {webAction.label}
              </Link>
            )}
            <Link href={ROUTES.tours} className="inline-flex min-h-11 items-center underline decoration-white/50 underline-offset-4 hover:decoration-white focus-visible:outline-2 focus-visible:outline-offset-4">
              Khám phá tour bản địa
            </Link>
          </div>
        </div>

        <div className="relative w-full max-w-md overflow-hidden rounded-3xl bg-[#F7F5EF] text-[#1C2928] shadow-xl">
          <div className="flex items-center gap-4 px-6 py-6 sm:px-8">
            <div className="grid size-14 shrink-0 place-items-center rounded-2xl bg-brand-teal">
              <BrandLogo inverse variant="icon" size={30} />
            </div>
            <div>
              <h3 className="text-2xl font-bold tracking-tight">TripMate</h3>
              <p className="mt-0.5 text-sm text-[#5B6E69]">Bản demo Android</p>
            </div>
          </div>
          <div className="mx-6 border-t border-dashed border-[#5B6E69]/45 sm:mx-8" />
          <div className="px-6 py-6 sm:px-8">
            {androidDownloadUrl ? (
              <>
                <a href={androidDownloadUrl} download="tripmate-demo.apk" className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-brand-teal px-4 py-3 text-sm font-bold text-white transition-colors hover:bg-[#103B39] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-brand-teal">
                  <span className="material-symbols-outlined text-xl" aria-hidden="true">download</span>
                  Tải APK cho Android
                </a>
                <p className="mt-3 text-sm leading-relaxed text-[#5B6E69]">Mở tệp APK đã tải trên điện thoại Android để cài đặt.</p>
              </>
            ) : (
              <p className="text-sm leading-relaxed text-[#5B6E69]">Hiện chưa có bản tải Android. Bạn vẫn có thể tìm tour và khám phá điểm đến trên web.</p>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
