import Link from 'next/link';

/** Shown to a Guest in place of the personalised tours: recommendations need a signed-in Traveler with interests. */
export function TourRecommendationsGuestPrompt() {
  return (
    <section
      aria-label="Gợi ý tour dành cho bạn"
      className="mb-8 flex flex-col gap-3 rounded-3xl border border-teal-200/80 bg-gradient-to-br from-teal-50/60 via-white to-teal-50/30 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6"
    >
      <div>
        <h2 className="text-lg font-black text-[#1C2928] sm:text-xl">Gợi ý tour dành cho bạn</h2>
        <p className="mt-1 text-sm text-slate-600">
          Đăng nhập và chọn sở thích du lịch để TripMate gợi ý các tour hợp với bạn, kèm lý do và độ phù hợp.
        </p>
      </div>
      <Link
        href="/sign-in?returnUrl=%2Ftours"
        className="inline-flex min-h-11 shrink-0 items-center justify-center rounded-xl bg-teal-600 px-5 text-sm font-bold text-white shadow-xs transition hover:bg-teal-700"
      >
        Đăng nhập
      </Link>
    </section>
  );
}
