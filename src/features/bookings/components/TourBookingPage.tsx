'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useState } from 'react';

import { useWebSession } from '@/features/auth/session/useWebSession';
import { getRoleWorkspaceDestination } from '@/features/auth/routing/roleNavigation';
import { getTravelerProfile } from '@/features/account/profile/travelerProfileApi';
import { getTourDetail, isTourDemoAllowedInCurrentEnv } from '@/features/public/tours/services/tourApi';
import type { TourDetailDto } from '@/features/public/tours/types/tour';
import { ROUTES } from '@/lib/routes';
import { TourBookingView } from './TourBookingView';
import { roleLabel } from '@/lib/displayLabels';
import { errorText } from '@/lib/vietnameseText';

interface TourBookingPageProps {
  id: string;
}

const handoffParams = ['scheduleId', 'adults', 'children', 'infants'];

interface ManualParty {
  tourId: string;
  scheduleId: string;
  adults: number;
  children: number;
  infants: number;
}

function readManualParty(id: string, scheduleId: string | undefined): ManualParty | undefined {
  const party = window.history.state?.tripMateBookingParty as ManualParty | undefined;
  if (!party || party.tourId !== id || party.scheduleId !== scheduleId) return;
  const counts = [party.adults, party.children, party.infants];
  if (counts.every(count => Number.isSafeInteger(count) && count >= 0)
      && party.adults >= 1 && counts.reduce((sum, count) => sum + count, 0) > 50) return party;
}

function bookingHandoffKey(id: string, params: Pick<URLSearchParams, 'getAll'>) {
  return JSON.stringify([id, ...handoffParams.map(key => params.getAll(key))]);
}

export function TourBookingPage({ id }: TourBookingPageProps) {
  const params = useSearchParams();
  const handoffKey = bookingHandoffKey(id, params);
  const [localUpdate, setLocalUpdate] = useState<{ from: string; to: string; contentKey: string } | null>(null);
  const isLocalUpdate = localUpdate && (localUpdate.from === handoffKey || localUpdate.to === handoffKey);
  const contentKey = isLocalUpdate ? localUpdate.contentKey : handoffKey;
  if (localUpdate && !isLocalUpdate) setLocalUpdate(null);
  else if (localUpdate && localUpdate.to === handoffKey && localUpdate.from !== handoffKey) {
    setLocalUpdate({ ...localUpdate, from: handoffKey });
  }

  const updateSelection = (scheduleId: string, adults: number, children: number, infants: number) => {
    const next = new URLSearchParams(params.toString());
    next.set('scheduleId', scheduleId);
    const largeManualParty = adults + children + infants > 50;
    if (!largeManualParty) {
      next.set('adults', String(adults));
      next.set('children', String(children));
      next.set('infants', String(infants));
    } else {
      for (const key of handoffParams.slice(1)) next.delete(key);
    }
    const nextKey = bookingHandoffKey(id, next);
    setLocalUpdate({ from: handoffKey, to: nextKey, contentKey });
    // The regular assisted-booking URL remains bounded. Larger manually entered parties
    // belong to this browser history entry and can be restored on reload without altering the handoff contract.
    window.history.replaceState(largeManualParty ? {
      tripMateBookingParty: { tourId: id, scheduleId, adults, children, infants },
    } : null, '', `${ROUTES.tourBooking(id)}?${next}${window.location.hash}`);
  };
  return <TourBookingContent key={contentKey} id={id} onSelectionChange={updateSelection} />;
}

function TourBookingContent({ id, onSelectionChange }: TourBookingPageProps & {
  onSelectionChange: (scheduleId: string, adults: number, children: number, infants: number) => void;
}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { status, context } = useWebSession();

  const isDemo =
    searchParams.get('demo') === '1' && isTourDemoAllowedInCurrentEnv();
  const scheduleId = searchParams.get('scheduleId') || undefined;
  const adultValues = searchParams.getAll('adults');
  const adults = adultValues.length === 1 ? adultValues[0] : '';
  // This technical handoff bound matches ChatQueryPlanValidator.MaximumPartySize.
  const initialAdultCount = /^[0-9]+$/.test(adults) && Number(adults) >= 1 && Number(adults) <= 50
    ? Number(adults) : undefined;
  const dependentCounts = ['children', 'infants'].map(key => {
    const values = searchParams.getAll(key);
    if (!values.length) return 0;
    return values.length === 1 && /^[0-9]+$/.test(values[0]) ? Number(values[0]) : NaN;
  });
  const validComposition = initialAdultCount !== undefined && dependentCounts.every(count => count >= 0 && count <= 50) &&
    initialAdultCount + dependentCounts[0] + dependentCounts[1] <= 50;

  const [tour, setTour] = useState<TourDetailDto | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [errorNotice, setErrorNotice] = useState<string | null>(null);
  const [profilePhone, setProfilePhone] = useState<string | null>(null);

  // Authentication & Role Redirection
  useEffect(() => {
    if (status === 'restoring') return;

    // Allow unauthenticated preview ONLY when demo mode is active in non-production
    if (status === 'unauthenticated' && !isDemo) {
      const returnUrl = `/tours/${id}/book${
        searchParams.toString() ? `?${searchParams.toString()}` : ''
      }`;
      router.replace(`${ROUTES.signIn}?returnUrl=${encodeURIComponent(returnUrl)}`);
    }
  }, [status, isDemo, id, searchParams, router]);

  // Load Tour details
  useEffect(() => {
    let isMounted = true;

    getTourDetail(id, { allowDemo: isDemo })
      .then((data) => {
        if (!isMounted) return;
        setTour(data);
      })
      .catch((err: unknown) => {
        if (!isMounted) return;
        const msg = errorText(err, 'Không thể tải chi tiết gói tour.');
        setErrorNotice(msg);
      })
      .finally(() => {
        if (isMounted) setLoading(false);
      });

    return () => {
      isMounted = false;
    };
  }, [id, isDemo]);

  // A telephone number is profile data and is deliberately not stored in the browser auth
  // session. Load it only for the authenticated Traveler who is booking the tour.
  useEffect(() => {
    if (status !== 'authenticated' || context?.role !== 'Traveler') return;

    let isMounted = true;
    getTravelerProfile()
      .then((profile) => {
        if (isMounted) setProfilePhone(profile.phoneNumber);
      })
      .catch(() => {
        // The booking page remains usable when the optional profile lookup is unavailable.
        if (isMounted) setProfilePhone(null);
      });

    return () => {
      isMounted = false;
    };
  }, [status, context?.role]);

  if (status === 'restoring' || loading) {
    return (
      <div className="flex min-h-screen flex-col bg-[#f8fafc]">
                <main className="flex flex-1 items-center justify-center p-8">
          <div className="flex flex-col items-center gap-3">
            <div
              className="h-9 w-9 animate-spin rounded-full border-3 border-[#103B39] border-t-transparent"
              aria-hidden="true"
            />
            <p className="text-xs font-semibold text-slate-500">
              Đang tải dữ liệu đặt tour…
            </p>
          </div>
        </main>
      </div>
    );
  }

  // Role Access Guard: Tour Operator or Admin
  if (status === 'authenticated' && context && context.role !== 'Traveler') {
    return (
      <div className="min-h-screen bg-[#f8fafc]">
                <main className="mx-auto max-w-xl px-4 py-16 text-center">
          <div className="rounded-3xl border border-slate-200 bg-white p-8 shadow-sm">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-amber-100 text-amber-700 mb-4">
              <span className="material-symbols-outlined text-3xl">block</span>
            </div>
            <h2 className="text-lg font-bold text-slate-900 mb-2">
              Tài khoản không thuộc phạm vi Đặt tour
            </h2>
            <p className="text-xs text-slate-600 leading-relaxed mb-6">
              Tính năng Đặt tour và Vé điện tử chỉ dành riêng cho tài khoản
              Du khách. Bạn hiện đang đăng nhập với vai trò{' '}
              <strong className="text-slate-900">{roleLabel(context.role)}</strong>.
            </p>
            <div className="flex flex-col sm:flex-row gap-3 justify-center">
              <Link
                href={getRoleWorkspaceDestination(context)}
                className="rounded-xl bg-[#103B39] px-5 py-2.5 text-xs font-bold text-white hover:bg-[#174B4A] transition"
              >
                Về Không gian làm việc ({roleLabel(context.role)})
              </Link>
              <Link
                href={ROUTES.home}
                className="rounded-xl border border-slate-200 px-5 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-100 transition"
              >
                Về Trang chủ
              </Link>
            </div>
          </div>
        </main>
      </div>
    );
  }

  // Pending BE or Tour Error
  if (errorNotice || !tour) {
    return (
      <div className="min-h-screen bg-[#f8fafc]">
                <main className="mx-auto max-w-2xl px-4 py-16 text-center">
          <div className="rounded-3xl border border-slate-200 bg-white p-8 shadow-sm">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-amber-50 text-amber-700 mb-4">
              <span className="material-symbols-outlined text-3xl">pending_actions</span>
            </div>
            <h2 className="text-lg font-bold text-slate-900 mb-2">
              Dịch vụ đang chờ hoàn tất kết nối API
            </h2>
            <p className="text-xs text-slate-600 leading-relaxed mb-4">
              {errorNotice || 'Gói tour chưa khả dụng hoặc đang cập nhật dữ liệu từ máy chủ.'}
            </p>

            {process.env.NODE_ENV !== 'production' && !isDemo && (
              <div className="mb-6 rounded-2xl bg-teal-50 border border-teal-200 p-4 text-xs text-teal-900 text-left">
                <p className="font-bold mb-1">Kiểm thử giao diện (Demo Preview):</p>
                <p className="text-teal-700 text-[11px] mb-3">
                  Bạn có thể kích hoạt chế độ xem trước dữ liệu mẫu đã được phê duyệt bằng cách nhấn vào nút bên dưới:
                </p>
                <Link
                  href={`/tours/${id}/book?demo=1${scheduleId ? `&scheduleId=${scheduleId}` : ''}`}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#103B39] px-4 py-2 text-xs font-bold text-white hover:bg-[#174B4A] transition"
                >
                  <span className="material-symbols-outlined text-sm">science</span>
                  <span>Mở giao diện đặt tour Demo (?demo=1)</span>
                </Link>
              </div>
            )}

            <div className="flex justify-center gap-3">
              <Link
                href={ROUTES.tours}
                className="rounded-xl border border-slate-200 px-5 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-100 transition"
              >
                Quay lại danh sách tour
              </Link>
            </div>
          </div>
        </main>
      </div>
    );
  }

  // Only read entry-local browser state after the tour loads on the client. An explicit URL
  // composition always follows the existing assisted booking validation instead.
  const manualParty = handoffParams.slice(1).every(key => !searchParams.has(key))
    ? readManualParty(id, scheduleId) : undefined;
  const maxRemainingSlots = Math.max(0, ...tour.schedules.map(schedule => schedule.remainingSlots));
  const restoredParty = manualParty && manualParty.adults + manualParty.children + manualParty.infants <= maxRemainingSlots
    ? manualParty : undefined;

  return (
    <div className="min-h-screen bg-[#f8fafc]">
            <main className="pb-16 pt-4">
        <TourBookingView
          tour={tour}
          initialScheduleId={scheduleId}
          initialAdultCount={restoredParty?.adults ?? (validComposition ? initialAdultCount : undefined)}
          initialChildCount={restoredParty?.children ?? (validComposition ? dependentCounts[0] : undefined)}
          initialInfantCount={restoredParty?.infants ?? (validComposition ? dependentCounts[1] : undefined)}
          partyResetNotice={Boolean(manualParty && !restoredParty)}
          isDemo={isDemo}
          userContext={context}
          profilePhone={profilePhone}
          onSelectionChange={onSelectionChange}
        />
      </main>
    </div>
  );
}
