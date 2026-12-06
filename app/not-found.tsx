import Link from 'next/link';

import { BrandLogo } from '@/components/brand/BrandLogo';
import { ROUTES } from '@/lib/routes';

export default function NotFound() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-[#F7F5EF] px-4">
      <div className="max-w-lg text-center">
        <div className="mb-8 flex justify-center">
          <BrandLogo />
        </div>
        <p className="font-mono text-sm font-bold text-[#174B4A]">404</p>
        <h1 className="mt-2 text-4xl font-extrabold text-[#1C2928]">Không tìm thấy trang</h1>
        <p className="mt-3 text-sm text-[#5B6E69]">Đường dẫn này chưa tồn tại trong TripMate.</p>
        <div className="mt-7 flex flex-col items-center justify-center gap-3 sm:flex-row">
          <Link
            href={ROUTES.home}
            className="inline-flex min-h-11 items-center justify-center gap-2 whitespace-nowrap rounded-xl bg-[#174B4A] px-5 py-3 text-sm font-bold text-white shadow-xs transition hover:bg-[#103B39]"
          >
            <span>Về trang chủ</span>
            <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <line x1="5" y1="12" x2="19" y2="12" />
              <polyline points="12 5 19 12 12 19" />
            </svg>
          </Link>
          <Link
            href={ROUTES.tours}
            className="inline-flex min-h-11 items-center justify-center whitespace-nowrap rounded-xl border border-[#DCE2DD] bg-white px-5 py-3 text-sm font-semibold text-[#1C2928] transition hover:bg-[#E8F0EA]/60"
          >
            Khám phá tour
          </Link>
        </div>
      </div>
    </main>
  );
}
