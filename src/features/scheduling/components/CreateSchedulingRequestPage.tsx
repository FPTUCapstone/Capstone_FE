'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';

import { useWebSession } from '@/features/auth/session/useWebSession';
import { getRoleWorkspaceDestination } from '@/features/auth/routing/roleNavigation';
import { ROUTES } from '@/lib/routes';
import { getSchedulingRequestInput } from '../services/schedulingApi';
import { savePlanDraft } from '../utils/planDraft';
import { draftFromSchedulingInput } from '../utils/planInput';
import { CreateSchedulingRequestForm } from './CreateSchedulingRequestForm';

export function CreateSchedulingRequestPage({
  stayPoiId,
  initialPoiId,
  fromRequestId,
}: {
  stayPoiId?: number;
  initialPoiId?: number;
  /** "Plan again" of an itinerary: the form starts from what was entered for it. */
  fromRequestId?: number;
} = {}) {
  const router = useRouter();
  const { status, context } = useWebSession();
  const userId = context?.role === 'Traveler' ? context.userId : null;
  const [source, setSource] = useState<{ state: 'loading' | 'ready' | 'failed'; unavailable: number }>(() => ({
    state: fromRequestId === undefined ? 'ready' : 'loading',
    unavailable: 0,
  }));
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (fromRequestId === undefined || userId === null) return;
    let cancelled = false;
    getSchedulingRequestInput(fromRequestId)
      .then((input) => {
        if (cancelled) return;
        // The form reads the draft when it mounts, so it is written before the form is shown.
        savePlanDraft(userId, draftFromSchedulingInput(input));
        // A reload then keeps what the traveler changes, instead of reading the old input again.
        window.history.replaceState(null, '', ROUTES.plan);
        setSource({ state: 'ready', unavailable: input.unavailablePlaceCount });
      })
      .catch(() => {
        if (!cancelled) setSource({ state: 'failed', unavailable: 0 });
      });
    return () => {
      cancelled = true;
    };
  }, [fromRequestId, userId, attempt]);

  useEffect(() => {
    if (status === 'unauthenticated') {
      const params = new URLSearchParams();
      if (stayPoiId) params.set('stayPoiId', String(stayPoiId));
      if (initialPoiId) params.set('poiId', String(initialPoiId));
      if (fromRequestId) params.set('fromRequest', String(fromRequestId));
      const returnUrl = params.toString() ? `${ROUTES.plan}?${params.toString()}` : ROUTES.plan;
      router.replace(`${ROUTES.signIn}?returnUrl=${encodeURIComponent(returnUrl)}`);
    } else if (status === 'authenticated' && context && context.role !== 'Traveler') {
      router.replace(getRoleWorkspaceDestination(context));
    }
  }, [status, context, router, stayPoiId, initialPoiId, fromRequestId]);

  if (status === 'restoring') {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F7F5EF]">
        <div className="flex flex-col items-center gap-3">
          <div
            className="h-8 w-8 animate-spin rounded-full border-3 border-[#174B4A] border-t-transparent"
            aria-hidden="true"
          />
          <p className="text-xs font-semibold text-[#5B6E69]">Đang tải kế hoạch du lịch…</p>
        </div>
      </div>
    );
  }

  if (status === 'unauthenticated' || !context || context.role !== 'Traveler') {
    return null;
  }

  return (
    <div className="min-h-screen bg-[#F7F5EF] text-[#1C2928]">

      <main className="px-4 py-6 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-7xl">
          {/* Breadcrumb */}
          <nav
            aria-label="Đường dẫn điều hướng"
            className="mb-3 flex items-center gap-1.5 text-xs font-medium text-[#5B6E69]"
          >
            <Link href={ROUTES.home} className="transition hover:text-[#174B4A]">
              Trang chủ
            </Link>
            <span aria-hidden="true">/</span>
            <span className="font-semibold text-[#1C2928]">Lập lịch trình</span>
          </nav>

          {/* Compact Page Header */}
          <div className="mb-6 text-center sm:text-left">
            <h1 className="text-2xl font-extrabold tracking-tight text-[#1C2928] sm:text-3xl">
              Lên lịch trình chuyến đi của bạn
            </h1>
            <p className="mt-1.5 max-w-2xl text-sm text-[#5B6E69]">
              Chọn điểm đến, thời gian và phương tiện — TripMate sẽ tự động sắp xếp cung đường hợp lý nhất.
            </p>
          </div>

          {source.state === 'loading' && (
            <p role="status" className="py-10 text-center text-sm font-semibold text-[#5B6E69]">
              Đang lấy thông tin của lịch trình…
            </p>
          )}
          {source.state === 'failed' && (
            <div role="alert" className="rounded-2xl border border-[#FDE68A] bg-[#FEF9F0] p-5 text-sm">
              <p className="font-semibold text-[#1C2928]">
                Chưa lấy được thông tin của lịch trình này, nên form chưa được điền.
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setSource({ state: 'loading', unavailable: 0 });
                    setAttempt((current) => current + 1);
                  }}
                  className="rounded-xl bg-[#174B4A] px-4 py-2 text-xs font-bold text-white hover:bg-[#103B39]"
                >
                  Thử lại
                </button>
                <button
                  type="button"
                  onClick={() => setSource({ state: 'ready', unavailable: 0 })}
                  className="rounded-xl border border-[#DCE2DD] bg-white px-4 py-2 text-xs font-semibold text-[#1C2928] hover:border-[#174B4A]"
                >
                  Tự điền form
                </button>
              </div>
            </div>
          )}
          {source.unavailable > 0 && (
            <p role="status" className="mb-4 rounded-xl border border-[#FDE68A] bg-[#FEF9F0] px-4 py-3 text-sm text-[#1C2928]">
              {source.unavailable} điểm của lịch trình cũ hiện không còn chọn được nên đã bỏ khỏi form.
            </p>
          )}

          {/* Form */}
          {source.state === 'ready' && (
            <CreateSchedulingRequestForm
              userId={context.userId}
              stayPoiId={stayPoiId}
              initialPoiId={initialPoiId}
              onSuccess={(itinerary) => router.push(ROUTES.itinerary(itinerary.itineraryId))}
              onSuccessTrip={(trip) => {
                const firstDay = trip.days[0];
                if (firstDay) {
                  router.push(ROUTES.itinerary(firstDay.itineraryId));
                }
              }}
            />
          )}
        </div>
      </main>

      <footer className="mt-16 border-t border-[#DCE2DD] bg-white/80 py-8 text-center text-xs text-[#5B6E69]">
        <div className="mx-auto max-w-7xl px-4">
          <p>© 2026 TripMate. Nền tảng du lịch thông minh Việt Nam.</p>
        </div>
      </footer>
    </div>
  );
}
