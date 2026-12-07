import Link from 'next/link';
import { BrandLogo } from '@/components/brand/BrandLogo';
import { ROUTES } from '@/lib/routes';

export function MobileAppShowcaseSection() {
  return (
    <section id="mobile-app" aria-labelledby="mobile-app-title" className="scroll-mt-20 border-b border-border bg-soft-accent px-4 py-12 sm:px-8 sm:py-16">
      <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-7">
        <div className="flex flex-wrap items-center gap-5">
          <div className="grid size-14 shrink-0 place-items-center rounded-2xl bg-brand-teal">
            <BrandLogo inverse variant="icon" size={30} />
          </div>
          <div>
            <h2 id="mobile-app-title" className="text-3xl font-extrabold tracking-tight text-text-primary">TripMate trên Android</h2>
            <p className="mt-2 max-w-lg text-sm leading-relaxed text-text-secondary sm:text-base">
              Tìm tour, xem lịch trình và mở vé điện tử khi bạn đang di chuyển.
            </p>
          </div>
        </div>
        <Link href={`${ROUTES.home}#android-download`} className="inline-flex min-h-11 items-center rounded-xl bg-brand-teal px-5 text-sm font-semibold text-white transition-colors hover:bg-primary-hover focus-visible:outline-2 focus-visible:outline-offset-2">
          Xem bản demo Android
        </Link>
      </div>
    </section>
  );
}
