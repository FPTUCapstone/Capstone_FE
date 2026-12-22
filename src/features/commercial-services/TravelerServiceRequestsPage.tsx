'use client';
import { ServiceOps } from '@/features/commercial-services/ServiceOps';
import { ServiceChanges, type ServiceChangesSummary } from '@/features/commercial-services/ServiceChanges';
import { withoutPostcode } from '@/lib/address';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';

import { ConfirmationDialog } from '@/components/ui/ConfirmationDialog';
import { StayRequestList } from '@/features/stays/TravelerStays';

import { useWebSession } from '@/features/auth/session/useWebSession';
import {
  getRoleDisplayLabel,
  getWorkspaceActionMeta,
} from '@/features/auth/routing/roleNavigation';
import { ROUTES } from '@/lib/routes';

import {
  answerServiceSuggestion,
  cancelTravelerServiceBooking,
  CommercialServiceApiError,
  commercialServiceRequest,
  completeMockServicePayment,
  createTravelerServicePayment,
  formatVietnamDateTime,
  formatVnd,
  getTravelerServiceBooking,
  listTravelerServiceBookings,
  resolveServiceCheckout,
  SERVICE_BOOKING_STATUS_LABELS,
  SERVICE_REFUND_POLICY_NOTICE,
  syncTravelerServicePayment,
  type CommercialCategory,
  type ServicePaymentState,
  type TravelerServiceBookingItem,
} from './commercialServiceApi';
import { myRequestsHref, type MyRequestsTab } from './myRequestsHref';
import { subscribeServiceBookingRefresh, subscribeTabReturnRefresh } from './serviceBookingSync';
import { hasConfirmationSlip, ServiceConfirmationSlip } from './ServiceConfirmationSlip';
import { TravelServicesTabs } from './TravelServicesTabs';
import { errorText } from '@/lib/vietnameseText';

const SURFACE_CARD =
  'rounded-2xl border border-[#DCE2DD] bg-white shadow-[0_4px_20px_-2px_rgba(0,21,42,0.045)]';

function StatusPill({ status }: { status: string }) {
  const label = SERVICE_BOOKING_STATUS_LABELS[status] ?? status;
  if (status === 'Confirmed' || status === 'Completed') {
    return (
      <span className="inline-flex rounded-full border border-[#A7F3D0] bg-[#E6F7F0] px-2.5 py-1 text-[11px] font-bold text-[#065F46]">
        {label}
      </span>
    );
  }
  if (status === 'PendingConfirmation' || status === 'AwaitingPayment') {
    return (
      <span className="inline-flex rounded-full border border-[#FDE68A] bg-[#FEF3E2] px-2.5 py-1 text-[11px] font-bold text-[#92400E]">
        {label}
      </span>
    );
  }
  return (
    <span className="inline-flex rounded-full border border-[#FECDD3] bg-[#FDECEF] px-2.5 py-1 text-[11px] font-bold text-[#991B1B]">
      {label}
    </span>
  );
}

type Notice = { tone: 'ok' | 'warn'; text: string };

const CANCELLED_BY_LABELS: Record<string, string> = {
  Traveler: 'bạn',
  Provider: 'nhà cung cấp',
  System: 'hệ thống',
};

function paymentOutcomeNotice(state: ServicePaymentState): Notice {
  if (state.refundStatus === 'Pending') {
    return { tone: 'warn', text: 'Nhà cung cấp sẽ hoàn tiền cho bạn. Kiểm tra trạng thái đặt chỗ và số tiền trong đơn.' };
  }
  return state.paymentStatus === 'Paid' || state.paymentStatus === 'DepositPaid'
    ? { tone: 'ok', text: 'Thanh toán thành công. Đặt chỗ của bạn đã được xác nhận.' }
    : { tone: 'warn', text: 'Chưa nhận được xác nhận thanh toán. Nếu bạn đã chuyển tiền, hệ thống sẽ tự ghi nhận trong ít phút; hãy kiểm tra lại sau đó.' };
}

/** A backend that predates `canCancel` only supports cancelling a pending request from here. */
function canCancel(item: TravelerServiceBookingItem): boolean {
  return item.canCancel ?? item.status === 'PendingConfirmation';
}

export type PaymentReturn = { result: 'return' | 'cancelled'; bookingId: number };

const REQUEST_TABS: { key: MyRequestsTab; label: string; icon: string; browseLabel: string }[] = [
  { key: 'stays', label: 'Lưu trú', icon: 'hotel', browseLabel: 'Tìm nơi ở' },
  { key: 'Vehicle', label: 'Thuê xe', icon: 'two_wheeler', browseLabel: 'Tìm xe thuê' },
  { key: 'Restaurant', label: 'Nhà hàng', icon: 'restaurant', browseLabel: 'Tìm nhà hàng' },
];

function browseHref(tab: MyRequestsTab, itineraryId?: number): string {
  const query = new URLSearchParams();
  if (tab !== 'stays') query.set('category', tab);
  if (itineraryId) query.set('itineraryId', String(itineraryId));
  const base = tab === 'stays' ? '/stays' : '/services';
  return query.size ? `${base}?${query}` : base;
}

/** Shared "Yêu cầu của tôi" page: stay inquiries, vehicle rentals and restaurant bookings in one place. */
export function TravelerServiceRequestsPage({ tab, itineraryId, paymentReturn, focusBookingId }: {
  tab: MyRequestsTab; itineraryId?: number; paymentReturn?: PaymentReturn;
  /** TM-253: a notification opens one booking; the page moves to that booking's tab. */
  focusBookingId?: number;
}) {
  const session = useWebSession();
  const router = useRouter();
  const [focusRevision, retryFocus] = useState(0);
  const focusKey = focusBookingId && session.status === 'authenticated' && session.context?.role === 'Traveler'
    ? JSON.stringify([session.context.userId ?? session.context.email, focusBookingId, focusRevision])
    : null;
  const [focus, setFocus] = useState<{ key: string; tab?: MyRequestsTab; error?: 'missing' | 'retry' } | null>(null);
  const activeFocus = focus?.key === focusKey ? focus : null;
  const focusTab = activeFocus?.tab;

  useEffect(() => {
    if (!focusBookingId || !focusKey) return;
    const controller = new AbortController();
    getTravelerServiceBooking(focusBookingId, controller.signal)
      .then((item) => {
        if (controller.signal.aborted) return;
        setFocus({ key: focusKey, tab: requestsTabOf(categoryOf(item)) });
      })
      .catch((err: unknown) => {
        // 404 also covers a booking that belongs to another traveler: say nothing more than "not found".
        if (!controller.signal.aborted) setFocus({
          key: focusKey,
          error: err instanceof CommercialServiceApiError && [403, 404].includes(err.status) ? 'missing' : 'retry',
        });
      });
    return () => controller.abort();
  }, [focusBookingId, focusKey]);

  useEffect(() => {
    if (focusTab && focusTab !== tab) router.replace(myRequestsHref(focusTab, itineraryId, focusBookingId), { scroll: false });
  }, [focusTab, tab, itineraryId, focusBookingId, router]);

  const [hotelRevision, setHotelRevision] = useState(0);
  const [manualRefreshSignal, setManualRefreshSignal] = useState(0);
  const activeMeta = REQUEST_TABS.find((t) => t.key === tab) ?? REQUEST_TABS[0];
  const listKey = (category: ServiceBookingCategory) =>
    JSON.stringify([session.status, session.context?.role, session.context?.userId ?? session.context?.email, itineraryId, category, focusRevision]);

  return (
    <div className="min-h-screen bg-[#F7F5EF]">
      <TravelServicesTabs active={tab} mode="requests" itineraryId={itineraryId} />

      <main className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="text-2xl font-extrabold text-[#1C2928]">Yêu cầu của tôi</h1>
            <p className="mt-1 text-sm text-[#5B6E69]">
              Theo dõi phản hồi của nhà cung cấp cho các yêu cầu Lưu trú, Thuê xe và Đặt bàn nhà hàng ở cùng một nơi.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {session.status === 'authenticated' && session.context?.role === 'Traveler' && (
              <button
                type="button"
                onClick={() => setManualRefreshSignal((value) => value + 1)}
                className="inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-xl border border-[#DCE2DD] bg-white px-3.5 py-2 text-xs font-bold text-[#174B4A] transition hover:border-[#174B4A] hover:bg-[#E8F0EA]"
              >
                <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                  refresh
                </span>
                Làm mới
              </button>
            )}
            <Link
              href={browseHref(tab, itineraryId)}
              className="inline-flex min-h-9 items-center gap-1.5 rounded-xl bg-[#174B4A] px-4 py-2 text-xs font-bold text-white transition hover:bg-[#103B39]"
            >
              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                add
              </span>
              {activeMeta.browseLabel}
            </Link>
          </div>
        </div>

        {itineraryId ? (
          <div className="mt-4 flex flex-wrap items-center gap-2 rounded-xl border border-[#C2D6CC] bg-[#E8F0EA] px-3.5 py-2 text-xs text-[#174B4A]">
            <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
              route
            </span>
            <span className="font-semibold">Chỉ hiển thị yêu cầu gắn với lịch trình #{itineraryId}.</span>
            <Link href={myRequestsHref(tab)} className="font-bold underline-offset-2 hover:underline">
              Xem tất cả yêu cầu
            </Link>
          </div>
        ) : null}

        <nav
          aria-label="Loại yêu cầu"
          className="mt-5 grid grid-cols-3 gap-1.5 rounded-2xl border border-[#DCE2DD] bg-white p-1.5 sm:inline-grid"
        >
          {REQUEST_TABS.map((item) => {
            const isActive = item.key === tab;
            return (
              <Link
                key={item.key}
                href={myRequestsHref(item.key, itineraryId)}
                aria-current={isActive ? 'page' : undefined}
                scroll={false}
                className={`inline-flex items-center justify-center gap-1.5 rounded-xl px-4 py-2 text-sm font-bold transition ${
                  isActive
                    ? 'bg-[#174B4A] text-white shadow-2xs'
                    : 'text-[#5B6E69] hover:bg-[#F7F5EF] hover:text-[#1C2928]'
                }`}
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  {item.icon}
                </span>
                {item.label}
              </Link>
            );
          })}
        </nav>

        {activeFocus?.error === 'retry' && (
          <div role="alert" className="mt-4 rounded-xl bg-[#FEF3E2] px-4 py-3 text-sm text-[#92400E]">
            Chưa tải được yêu cầu.{' '}
            <button type="button" className="font-semibold underline" onClick={() => retryFocus(value => value + 1)}>
              Tải lại yêu cầu #{focusBookingId}
            </button>
          </div>
        )}
        {activeFocus?.error === 'missing' ? (
          <p role="status" className="mt-4 rounded-xl border border-[#FDE68A] bg-[#FEF3E2] px-4 py-3 text-sm font-semibold text-[#92400E]">
            Không tìm thấy yêu cầu #{focusBookingId} trong tài khoản này. Hãy kiểm tra bạn đã đăng nhập đúng tài khoản.
          </p>
        ) : null}

        <div className="mt-6">
          {tab === 'stays' ? (
            <div className="space-y-8">
              {/* Accepted hotel offers become service bookings: pay, cancel and refund live here (TM-231). */}
              <CommercialRequestList
                key={listKey('Hotel') + ':' + hotelRevision}
                session={session}
                itineraryId={itineraryId}
                category="Hotel"
                paymentReturn={paymentReturn}
                focusBookingId={focusBookingId}
                externalRefreshSignal={manualRefreshSignal}
                heading="Đặt phòng"
                hideWhenEmpty
              />
              <StayRequestList itineraryId={itineraryId} embedded onBookingChange={() => setHotelRevision(value => value + 1)} />
            </div>
          ) : (
            <CommercialRequestList
              key={listKey(tab)}
              session={session}
              itineraryId={itineraryId}
              category={tab}
              paymentReturn={paymentReturn}
              focusBookingId={focusBookingId}
              externalRefreshSignal={manualRefreshSignal}
            />
          )}
        </div>
      </main>
    </div>
  );
}

type ServiceBookingCategory = CommercialCategory | 'Hotel';

function requestsTabOf(category: ServiceBookingCategory): MyRequestsTab {
  return category === 'Hotel' ? 'stays' : category;
}

function categoryOf(item: TravelerServiceBookingItem): ServiceBookingCategory {
  return item.serviceCategory === 'Vehicle' || item.serviceCategory === 'Restaurant' ? item.serviceCategory : 'Hotel';
}

function CommercialRequestList({ session: { status: sessionStatus, context }, itineraryId, category, paymentReturn, focusBookingId, externalRefreshSignal = 0, heading, hideWhenEmpty }: {
  session: ReturnType<typeof useWebSession>;
  itineraryId?: number;
  category: ServiceBookingCategory;
  paymentReturn?: PaymentReturn;
  focusBookingId?: number;
  externalRefreshSignal?: number;
  /** Optional section title, used when the list shares a tab with another list. */
  heading?: string;
  /** Render nothing when there is no booking (and nothing to report) instead of the empty state. */
  hideWhenEmpty?: boolean;
}) {
  const [items, setItems] = useState<TravelerServiceBookingItem[]>([]);
  const itemsRef = useRef<TravelerServiceBookingItem[]>([]);
  useEffect(() => {
    itemsRef.current = items;
  }, [items]);
  useEffect(() => {
    if (category !== 'Hotel' || !items.length) return;
    const target = window.location.hash.slice(1);
    if (/^service-booking-\d+$/.test(target)) document.getElementById(target)?.scrollIntoView?.({ block: 'center' });
  }, [category, items]);

  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(false);
  const [error, setError] = useState('');
  const [actionError, setActionError] = useState('');
  const [busyId, setBusyId] = useState<number | null>(null);
  const [cancelTarget, setCancelTarget] = useState<TravelerServiceBookingItem | null>(null);
  const [statusFilter, setStatusFilter] = useState<'all' | 'action' | 'confirmed' | 'history'>('all');
  const [expandedCards, setExpandedCards] = useState<Record<number, boolean>>({});
  const [revision, setRevision] = useState(0);
  const [syncSignal, setSyncSignal] = useState(0);
  const lastExternalSignal = useRef(externalRefreshSignal);

  useEffect(() => {
    if (externalRefreshSignal === lastExternalSignal.current) return;
    lastExternalSignal.current = externalRefreshSignal;
    setRevision((value) => value + 1);
    setSyncSignal((value) => value + 1);
  }, [externalRefreshSignal]);

  // Auto-sync the booking list, ServiceOps, and ServiceChanges on realtime notifications, notification clicks,
  // or returning to this tab after the provider acts in another window.
  useEffect(() => {
    if (sessionStatus !== 'authenticated' || context?.role !== 'Traveler') return;
    const unsubscribeSync = subscribeServiceBookingRefresh((event) => {
      if (
        event.bookingId !== undefined &&
        event.bookingId !== focusBookingId &&
        !itemsRef.current.some((row) => row.id === event.bookingId)
      ) {
        return;
      }
      setRevision((value) => value + 1);
      setSyncSignal((value) => value + 1);
      if (event.source === 'notification-click' && event.bookingId !== undefined) {
        document.getElementById(`service-booking-${event.bookingId}`)?.scrollIntoView?.({ block: 'start', behavior: 'smooth' });
      }
    });
    const unsubscribeReturn = subscribeTabReturnRefresh(() => {
      setRevision((value) => value + 1);
      setSyncSignal((value) => value + 1);
    });
    return () => {
      unsubscribeSync();
      unsubscribeReturn();
    };
  }, [sessionStatus, context?.role, focusBookingId]);
  // One idempotency key per answer until it succeeds, so a retry after a network error never books twice.
  const suggestionKeys = useRef(new Map<string, string>());
  const [suggestionTarget, setSuggestionTarget] = useState<{ item: TravelerServiceBookingItem; answer: 'accept' | 'decline' } | null>(null);
  const [paymentNotice, setPaymentNotice] = useState<Notice | null>(
    paymentReturn?.result === 'cancelled'
      ? { tone: 'warn', text: 'Bạn đã hủy thanh toán. Yêu cầu vẫn được giữ đến hạn thanh toán; bạn có thể bấm Thanh toán ngay để thử lại.' }
      : null,
  );

  // Back from the payOS checkout: ask the backend to confirm the payment once, then show the real outcome.
  useEffect(() => {
    if (paymentReturn?.result !== 'return' || sessionStatus !== 'authenticated' || context?.role !== 'Traveler') return;
    let cancelled = false;
    syncTravelerServicePayment(paymentReturn.bookingId)
      .then((state) => {
        if (cancelled) return;
        setPaymentNotice(paymentOutcomeNotice(state));
        setRevision((value) => value + 1);
      })
      .catch((err: Error) => {
        if (cancelled) return;
        setPaymentNotice({ tone: 'warn', text: `Chưa kiểm tra được thanh toán: ${errorText(err, 'vui lòng tải lại trang sau ít phút.')}` });
      });
    return () => { cancelled = true; };
  }, [paymentReturn?.result, paymentReturn?.bookingId, sessionStatus, context?.role]);

  // Coming back from payOS with the browser's Back button restores this page as it was, still marked busy.
  useEffect(() => {
    const onPageShow = (event: PageTransitionEvent) => {
      if (event.persisted) { setBusyId(null); setRevision((value) => value + 1); }
    };
    window.addEventListener('pageshow', onPageShow);
    return () => window.removeEventListener('pageshow', onPageShow);
  }, []);

  useEffect(() => {
    if (sessionStatus !== 'authenticated' || context?.role !== 'Traveler') return;

    const controller = new AbortController();

    listTravelerServiceBookings({
      category,
      itineraryId,
      signal: controller.signal,
    })
      .then(async (list) => {
        // TM-253: a booking opened from a notification may sit on a later page; show it first.
        let focused: TravelerServiceBookingItem | null = null;
        if (focusBookingId && !list.some((x) => x.id === focusBookingId)) {
          focused = await getTravelerServiceBooking(focusBookingId, controller.signal).catch(() => null);
          if (focused && categoryOf(focused) !== category) focused = null;
        }
        if (controller.signal.aborted) return;
        setItems(focused ? [focused, ...list] : list);
        setHasMore(list.length === 20);
        setError('');
        setLoading(false);
      })
      .catch((err: Error) => {
        if (!controller.signal.aborted) {
          setError(errorText(err, 'Không thể tải danh sách yêu cầu. Vui lòng thử lại.'));
          setLoading(false);
        }
      });

    return () => controller.abort();
  }, [sessionStatus, context?.role, category, itineraryId, revision, focusBookingId]);

  // Scroll once to the booking opened from a notification.
  const scrolledTo = useRef<number | null>(null);
  useEffect(() => {
    if (loading || !focusBookingId || scrolledTo.current === focusBookingId) return;
    const card = document.getElementById(`service-booking-${focusBookingId}`);
    if (!card) return;
    scrolledTo.current = focusBookingId;
    card.scrollIntoView?.({ block: 'start', behavior: 'smooth' });
  }, [loading, items, focusBookingId]);

  async function loadMore() {
    if (loadingMore || !hasMore || items.length === 0) return;
    setLoadingMore(true);
    try {
      const next = await listTravelerServiceBookings({
        beforeId: items.at(-1)?.id,
        category,
        itineraryId,
      });
      setItems((prev) => {
        const seen = new Set(prev.map((x) => x.id));
        return [...prev, ...next.filter((x) => !seen.has(x.id))];
      });
      setHasMore(next.length === 20);
    } catch (err) {
      setError(errorText(err, 'Không thể tải thêm yêu cầu.'));
    } finally {
      setLoadingMore(false);
    }
  }

  /** Runs one action at a time; a failure reloads the list, since it usually means the booking moved on. */
  async function runAction(item: TravelerServiceBookingItem, fallback: string, action: () => Promise<void>) {
    if (busyId !== null) return;
    setBusyId(item.id);
    setActionError('');
    setPaymentNotice(null);
    try {
      await action();
    } catch (err) {
      setActionError(errorText(err, fallback));
      setRevision((value) => value + 1);
      setBusyId(null);
    }
  }

  function reviewRefund(item: TravelerServiceBookingItem, decision: 'received' | 'dispute') {
    const prompt = decision === 'received'
      ? 'Bạn đã kiểm tra tài khoản và nhận đủ ' + formatVnd(item.refundReported ?? 0) + ' cho ' + item.requestCode + '?'
      : 'Báo chưa nhận đủ tiền và yêu cầu đối soát ' + item.requestCode + '?';
    if (!window.confirm(prompt)) return;
    void runAction(item, 'Không thể cập nhật. Kiểm tra lại đơn.', async () => {
      await commercialServiceRequest('/traveler/service-booking-requests/' + item.id + '/refund-review', {
        method: 'POST', body: JSON.stringify({ decision, version: item.refundVersion }),
      });
      finishAction({ tone: 'ok', text: decision === 'received' ? 'Đã ghi nhận khoản tiền bạn nhận.' : 'Đã gửi yêu cầu đối soát.' });
    });
  }

  function answerSuggestion(item: TravelerServiceBookingItem, answer: 'accept' | 'decline') {
    setSuggestionTarget(null);
    const when = formatVietnamDateTime(item.suggestedStartAtUtc ?? '');
    const key = suggestionKeys.current.get(item.id + answer) ?? crypto.randomUUID();
    suggestionKeys.current.set(item.id + answer, key);
    void runAction(item, 'Đề xuất không còn hiệu lực, giá đã đổi hoặc giờ này đã hết chỗ.', async () => {
      const created = await answerServiceSuggestion(item.id, answer, key, item.suggestedAmount);
      suggestionKeys.current.delete(item.id + answer);
      finishAction({ tone: 'ok', text: answer === 'accept'
        ? 'Đã tạo đơn mới ' + created.requestCode + ' vào ' + when + '.'
        : 'Đã báo nhà cung cấp bạn không nhận giờ đề xuất.' });
    });
  }

  function finishAction(notice: Notice) {
    setPaymentNotice(notice);
    setRevision((value) => value + 1);
    setBusyId(null);
  }

  function handlePay(item: TravelerServiceBookingItem) {
    return runAction(item, 'Không thể mở trang thanh toán. Vui lòng thử lại.', async () => {
      const checkout = resolveServiceCheckout((await createTravelerServicePayment(item.id)).checkoutUrl);
      if (!checkout) throw new Error('Liên kết thanh toán không hợp lệ. Vui lòng thử lại.');
      if (checkout.kind === 'external') {
        // Stays busy until the browser leaves; a payment is only confirmed by the backend, never by this page.
        window.location.assign(checkout.url);
        return;
      }
      finishAction(paymentOutcomeNotice(await completeMockServicePayment(item.id)));
    });
  }

  function handleCheckPayment(item: TravelerServiceBookingItem) {
    return runAction(item, 'Không thể kiểm tra thanh toán. Vui lòng thử lại.', async () => {
      finishAction(paymentOutcomeNotice(await syncTravelerServicePayment(item.id)));
    });
  }

  async function handleCancel(item: TravelerServiceBookingItem) {
    await runAction(item, 'Không thể hủy yêu cầu. Vui lòng tải lại.', async () => {
      const receipt = await cancelTravelerServiceBooking(item.id, item.cancelRefundAmount);
      const refund = receipt.refundAmount ?? 0;
      finishAction({
        tone: 'ok',
        text: refund > 0
          ? `Đã hủy ${item.requestCode}. Nhà cung cấp sẽ hoàn ${formatVnd(refund)} cho bạn.`
          : `Đã hủy ${item.requestCode}.`,
      });
    });
    setCancelTarget(null);
  }

  // A secondary list (e.g. hotel bookings above stay inquiries) stays out of the way until it has something to show.
  if (hideWhenEmpty && !paymentNotice && !actionError && !error && (sessionStatus !== 'authenticated' || context?.role !== 'Traveler' || loading || items.length === 0)) {
    return null;
  }

  return (
    <>
        <div className="space-y-4">
          {heading ? <h2 className="text-lg font-extrabold text-[#1C2928]">{heading}</h2> : null}
          {paymentNotice && (
            <p
              role="status"
              className={`rounded-xl border px-4 py-3 text-sm font-semibold ${paymentNotice.tone === 'ok'
                ? 'border-[#A7F3D0] bg-[#E6F7F0] text-[#065F46]'
                : 'border-[#FDE68A] bg-[#FEF3E2] text-[#92400E]'}`}
            >
              {paymentNotice.text}
            </p>
          )}
          {sessionStatus === 'unauthenticated' ? (
            <div className={`${SURFACE_CARD} p-8 text-center`}>
              <p className="text-sm font-bold text-[#1C2928]">
                Vui lòng đăng nhập tài khoản Du khách để xem các yêu cầu dịch vụ của bạn.
              </p>
              {paymentReturn ? (
                <p className="mt-2 text-sm text-[#5B6E69]">
                  Nếu bạn thanh toán từ ứng dụng TripMate, hãy quay lại ứng dụng để xem kết quả.
                </p>
              ) : null}
              <Link
                href={`${ROUTES.signIn}?returnUrl=${encodeURIComponent(myRequestsHref(requestsTabOf(category), itineraryId, focusBookingId))}`}
                className="mt-4 inline-flex rounded-xl bg-[#174B4A] px-5 py-2.5 text-sm font-bold text-white"
              >
                Đăng nhập
              </Link>
            </div>
          ) : context && context.role !== 'Traveler' ? (
            (() => {
              const workspaceAction = getWorkspaceActionMeta(context);
              return (
                <div className="space-y-3 rounded-2xl border border-[#FDE68A] bg-[#FEF3E2] p-5 text-sm font-semibold text-[#92400E]">
                  <p>
                    Khu vực này dành cho tài khoản Du khách. Bạn đang đăng nhập với vai trò{' '}
                    <strong>{getRoleDisplayLabel(context.role)}</strong>.
                  </p>
                  {workspaceAction && (
                    <Link
                      href={workspaceAction.href}
                      className="inline-flex rounded-xl bg-[#174B4A] px-4 py-2 text-xs font-bold text-white transition hover:bg-[#103B39]"
                    >
                      {workspaceAction.label}
                    </Link>
                  )}
                </div>
              );
            })()
          ) : (
            <>
              {actionError ? (
                <div role="alert" className="mb-4 rounded-2xl border border-[#FECDD3] bg-[#FDECEF] p-4 text-sm font-semibold text-[#991B1B]">
                  {actionError}
                </div>
              ) : null}

              {error ? (
                <div role="alert" className="rounded-2xl border border-[#FECDD3] bg-[#FDECEF] p-4 text-sm font-semibold text-[#991B1B]">
                  {error}
                </div>
              ) : null}

              {loading ? (
                <div className="space-y-3">
                  {Array.from({ length: 3 }).map((_, idx) => (
                    <div
                      key={idx}
                      className="h-32 animate-pulse rounded-2xl border border-[#DCE2DD] bg-white"
                    />
                  ))}
                </div>
              ) : items.length === 0 ? (
                <div className={`${SURFACE_CARD} p-10 text-center`}>
                  <span className="material-symbols-outlined text-[40px] text-[#7C8E89]" aria-hidden="true">
                    receipt_long
                  </span>
                  <h2 className="mt-2 text-base font-bold text-[#1C2928]">
                    {category === 'Vehicle' ? 'Chưa có yêu cầu thuê xe nào' : 'Chưa có yêu cầu đặt bàn nào'}
                  </h2>
                  <p className="mt-1 text-sm text-[#5B6E69]">
                    {category === 'Vehicle'
                      ? 'Chọn xe máy hoặc ô tô tự lái để gửi yêu cầu giữ xe cho chuyến đi.'
                      : 'Chọn nhà hàng và khung giờ để gửi yêu cầu giữ bàn cho chuyến đi.'}
                  </p>
                  <Link
                    href={browseHref(requestsTabOf(category), itineraryId)}
                    className="mt-4 inline-flex rounded-xl bg-[#174B4A] px-4 py-2 text-xs font-bold text-white transition hover:bg-[#103B39]"
                  >
                    {category === 'Vehicle' ? 'Tìm xe thuê' : 'Tìm nhà hàng'}
                  </Link>
                </div>
              ) : (
                <>
                  {items.length > 1 && (() => {
                    const needsAction = (x: TravelerServiceBookingItem) =>
                      x.status === 'PendingConfirmation' ||
                      x.status === 'AwaitingPayment' ||
                      x.refundStatus === 'Pending' ||
                      (x.status === 'Rejected' && Boolean(x.suggestedStartAtUtc));
                    const actionCount = items.filter(needsAction).length;
                    const confirmedCount = items.filter((x) => x.status === 'Confirmed').length;
                    const historyCount = items.filter((x) => !needsAction(x) && x.status !== 'Confirmed').length;
                    const chips: { key: 'all' | 'action' | 'confirmed' | 'history'; label: string; count: number }[] = [
                      { key: 'all', label: 'Tất cả', count: items.length },
                      { key: 'action', label: 'Cần xử lý', count: actionCount },
                      { key: 'confirmed', label: 'Đã xác nhận', count: confirmedCount },
                      { key: 'history', label: 'Lịch sử', count: historyCount },
                    ];
                    return (
                      <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Lọc trạng thái đơn">
                        {chips.map((chip) => {
                          const activeChip = statusFilter === chip.key;
                          return (
                            <button
                              key={chip.key}
                              type="button"
                              aria-pressed={activeChip}
                              onClick={() => setStatusFilter(chip.key)}
                              className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-bold transition ${
                                activeChip
                                  ? 'border-[#174B4A] bg-[#174B4A] text-white'
                                  : 'border-[#DCE2DD] bg-white text-[#5B6E69] hover:border-[#174B4A] hover:text-[#174B4A]'
                              }`}
                            >
                              <span>{chip.label}</span>
                              <span
                                className={`rounded-full px-1.5 py-0.5 text-[10px] ${
                                  activeChip ? 'bg-white/20 text-white' : 'bg-[#F2EFE6] text-[#3B4E4A]'
                                }`}
                              >
                                {chip.count}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    );
                  })()}

                  {(() => {
                    const needsAction = (x: TravelerServiceBookingItem) =>
                      x.status === 'PendingConfirmation' ||
                      x.status === 'AwaitingPayment' ||
                      x.refundStatus === 'Pending' ||
                      (x.status === 'Rejected' && Boolean(x.suggestedStartAtUtc));
                    const visibleItems = statusFilter === 'all'
                      ? items
                      : statusFilter === 'action'
                        ? items.filter(needsAction)
                        : statusFilter === 'confirmed'
                          ? items.filter((x) => x.status === 'Confirmed')
                          : items.filter((x) => !needsAction(x) && x.status !== 'Confirmed');

                    if (visibleItems.length === 0) {
                      return (
                        <div className={`${SURFACE_CARD} p-6 text-center text-sm text-[#5B6E69]`}>
                          Không có đơn nào trong nhóm lọc này.{' '}
                          <button
                            type="button"
                            onClick={() => setStatusFilter('all')}
                            className="font-bold text-[#174B4A] underline-offset-2 hover:underline"
                          >
                            Xem tất cả ({items.length})
                          </button>
                        </div>
                      );
                    }

                    return visibleItems.map((item) => {
                      const isVehicle = item.serviceCategory === 'Vehicle';
                      const isHotel = item.serviceCategory === 'Hotel';
                      const awaitingPayment = item.status === 'AwaitingPayment' && (item.amountDueOnline ?? 0) > 0;
                      const prepaid = (item.amountDueOnline ?? 0) > 0;
                      const hasSlip = hasConfirmationSlip(item);
                      const hasNoShowOps = item.status === 'NoShow' && Boolean(item.hasServiceUse);
                      const hasDetails = hasSlip || hasNoShowOps;
                      const defaultExpanded = items.length === 1 || item.id === focusBookingId;
                      const isExpanded = expandedCards[item.id] ?? defaultExpanded;
                      const placeSummary = item.locationAddress || item.fulfilmentLocationLabel
                        ? withoutPostcode(String(item.locationAddress || item.fulfilmentLocationLabel))
                        : null;

                      return (
                        <article
                          key={item.id}
                          id={`service-booking-${item.id}`}
                          aria-current={item.id === focusBookingId ? 'true' : undefined}
                          className={`${SURFACE_CARD} scroll-mt-24 p-4 sm:p-5 ${item.id === focusBookingId ? 'ring-2 ring-[#174B4A]' : ''}`}
                        >
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="font-mono text-xs font-extrabold text-[#174B4A]">
                                  {item.requestCode}
                                </span>
                                {item.serviceCategory ? (
                                  <span className="rounded-full bg-[#F2EFE6] px-2.5 py-0.5 text-[11px] font-bold text-[#3B4E4A]">
                                    {isVehicle ? 'Thuê xe' : isHotel ? 'Lưu trú' : 'Nhà hàng'}
                                  </span>
                                ) : null}
                                {item.providerName ? (
                                  <span className="text-xs font-semibold text-[#5B6E69]">
                                    · {item.providerName}
                                  </span>
                                ) : null}
                              </div>
                              <h2 className="mt-1 text-base font-extrabold text-[#1C2928]">
                                {item.serviceName}
                              </h2>
                              {placeSummary ? (
                                <p className="mt-0.5 flex items-center gap-1 text-xs text-[#5B6E69]">
                                  <span className="material-symbols-outlined text-[14px] text-[#174B4A]" aria-hidden="true">
                                    location_on
                                  </span>
                                  <span className="truncate">{placeSummary}</span>
                                </p>
                              ) : null}
                            </div>
                            <StatusPill status={item.status} />
                          </div>

                          <dl className="mt-3 grid gap-2 rounded-xl border border-[#EEF1ED] bg-[#FBF9F4] p-3 text-xs text-[#5B6E69] sm:grid-cols-3">
                            <div>
                              <dt className="font-semibold text-[#1C2928]">
                                {isVehicle ? 'Thời gian thuê' : 'Thời gian đến'}
                              </dt>
                              <dd className="mt-0.5 font-medium text-[#1C2928]">
                                {formatVietnamDateTime(item.startsAt)}
                                {item.endsAt ? ` → ${formatVietnamDateTime(item.endsAt)}` : ''}
                              </dd>
                            </div>
                            <div>
                              <dt className="font-semibold text-[#1C2928]">
                                {isVehicle ? 'Số lượng xe' : isHotel ? 'Số phòng' : 'Số khách / suất'}
                              </dt>
                              <dd className="mt-0.5 font-medium text-[#1C2928]">{item.quantity}</dd>
                            </div>
                            <div>
                              <dt className="font-semibold text-[#1C2928]">
                                {item.actualAmount != null ? 'Chi phí thực tế' : prepaid ? 'Tổng tiền' : 'Ước tính'}
                              </dt>
                              <dd className="mt-0.5 font-extrabold text-[#174B4A]">
                                {formatVnd(item.actualAmount ?? item.estimatedAmount)}
                              </dd>
                            </div>
                          </dl>

                          {item.status === 'PendingConfirmation' && item.responseDeadlineUtc ? (
                            <p className="mt-2.5 text-xs font-medium text-[#92400E]">
                              Nhà cung cấp cần phản hồi trước {formatVietnamDateTime(item.responseDeadlineUtc)}.
                            </p>
                          ) : null}

                          {awaitingPayment ? (
                            <p className="mt-2.5 rounded-xl border border-[#FDE68A] bg-[#FEF3E2] px-3 py-2 text-xs font-semibold text-[#92400E]">
                              Cần thanh toán {formatVnd(item.amountDueOnline ?? 0)}
                              {item.paymentDeadline ? ` trước ${formatVietnamDateTime(item.paymentDeadline)}` : ''} để giữ chỗ.
                            </p>
                          ) : null}

                          {item.status === 'Confirmed' && (item.amountPaid ?? 0) > 0 ? (
                            <p className="mt-2 text-xs font-medium text-[#065F46]">
                              Đã thanh toán {formatVnd(item.amountPaid ?? 0)} qua payOS.
                            </p>
                          ) : null}

                          {item.refundStatus === 'Pending' ? (
                            <section aria-label="Theo dõi hoàn tiền" className="mt-3 rounded-xl bg-amber-50 p-4 text-sm text-amber-950">
                              <strong>{item.refundDisputedAt ? 'Đã yêu cầu đối soát' : item.refundReference ? 'Chờ bạn kiểm tra tài khoản' : 'Đang chờ đối tác chuyển tiền'}</strong>
                              <p>Đối tác đang hoàn {formatVnd((item.refundAmount ?? 0) - (item.refundSettled ?? 0))} cho bạn.</p>
                              {(item.refundSettled ?? 0) > 0 && <p>Đã nhận trước đó {formatVnd(item.refundSettled ?? 0)}</p>}
                              {item.refundReference && <p className="break-all">Mã giao dịch {item.refundReference} · {formatVnd(item.refundReported ?? 0)}</p>}
                              {item.refundVersion && <div className="mt-2 flex flex-wrap gap-3">
                                {(item.refundReported ?? 0) > 0 && <button type="button" disabled={busyId !== null} className="rounded-lg bg-emerald-800 px-3 py-2 text-white" onClick={() => reviewRefund(item, 'received')}>Đã nhận {formatVnd(item.refundReported ?? 0)}</button>}
                                {!item.refundDisputedAt && <button type="button" disabled={busyId !== null} className="py-2 font-semibold underline" onClick={() => reviewRefund(item, 'dispute')}>Báo chưa nhận đủ tiền</button>}
                              </div>}
                            </section>
                          ) : item.refundStatus === 'Completed' ? (
                            <p className="mt-2 text-xs font-medium text-[#065F46]">
                              Đã hoàn {formatVnd(item.refundAmount ?? 0)} cho bạn.
                              {item.refundReference ? ` Mã giao dịch: ${item.refundReference}.` : ''}
                            </p>
                          ) : null}

                          {item.rejectionReason ? (
                            <div className="mt-3 rounded-xl border border-[#FECDD3] bg-[#FDECEF] px-3 py-2 text-xs text-[#991B1B]">
                              <strong>Lý do từ chối:</strong> {item.rejectionReason}
                            </div>
                          ) : null}

                          {item.status === 'Rejected' && item.suggestedStartAtUtc ? (
                            <section aria-label="Giờ nhà cung cấp đề xuất" className="mt-3 rounded-xl border border-[#BFDBFE] bg-[#EFF6FF] p-3 text-xs text-[#1E3A8A]">
                              <p>
                                <strong>Nhà cung cấp đề xuất {formatVietnamDateTime(item.suggestedStartAtUtc)}</strong>
                                {item.suggestionValidUntilUtc ? ` · Đồng ý trước ${formatVietnamDateTime(item.suggestionValidUntilUtc)}` : ''}
                              </p>
                              <p className="mt-1">Cùng số lượng, thời lượng và ghi chú. Giá theo bảng giá hiện tại
                                {item.suggestedAmount != null ? `: ${formatVnd(item.suggestedAmount)} (trước đây ${formatVnd(item.estimatedAmount)})` : ''}.</p>
                              <div className="mt-2 flex flex-wrap gap-3">
                                <button type="button" disabled={busyId !== null} onClick={() => setSuggestionTarget({ item, answer: 'accept' })}
                                  className="rounded-lg bg-[#174B4A] px-3 py-2 font-semibold text-white disabled:opacity-50">Đồng ý giờ này</button>
                                <button type="button" disabled={busyId !== null} onClick={() => setSuggestionTarget({ item, answer: 'decline' })}
                                  className="py-2 font-semibold underline disabled:opacity-50">Không nhận giờ này</button>
                              </div>
                            </section>
                          ) : null}

                          {item.status === 'Cancelled' && item.cancelledBy ? (
                            <p className="mt-2 text-xs text-[#5B6E69]">
                              Đã hủy bởi {CANCELLED_BY_LABELS[item.cancelledBy] ?? item.cancelledBy}.
                              {item.cancellationReason ? ` Lý do: ${item.cancellationReason}` : ''}
                            </p>
                          ) : null}

                          {item.status === 'Cancelled' && item.refundStatus === 'Pending'
                            && (item.providerContactPhone || item.providerContactEmail) ? (
                            <p className="mt-2 text-xs text-[#5B6E69]">
                              Liên hệ nhà cung cấp về khoản hoàn:{' '}
                              {[item.providerContactPhone, item.providerContactEmail].filter(Boolean).join(' · ')}
                            </p>
                          ) : null}

                          {item.itineraryId || canCancel(item) || awaitingPayment || hasDetails ? (
                            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[#EFF2F0] pt-3">
                              <div className="flex flex-wrap items-center gap-3">
                                {item.itineraryId ? (
                                  <Link
                                    href={`/itinerary/${item.itineraryId}`}
                                    className="text-xs font-bold text-[#174B4A] hover:underline"
                                  >
                                    Mở lịch trình #{item.itineraryId}
                                  </Link>
                                ) : null}
                                {hasDetails ? (
                                  <button
                                    type="button"
                                    aria-expanded={isExpanded}
                                    onClick={() =>
                                      setExpandedCards((prev) => ({
                                        ...prev,
                                        [item.id]: !isExpanded,
                                      }))
                                    }
                                    className="inline-flex min-h-9 cursor-pointer items-center gap-1 rounded-xl border border-[#C2D6CC] bg-[#F2F7F4] px-3 py-1.5 text-xs font-bold text-[#174B4A] transition hover:border-[#174B4A] hover:bg-[#E8F0EA]"
                                  >
                                    <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                                      {isExpanded ? 'unfold_less' : 'receipt_long'}
                                    </span>
                                    <span>{isExpanded ? 'Thu gọn chi tiết' : 'Xem phiếu & chi tiết'}</span>
                                  </button>
                                ) : null}
                              </div>

                              <div className="flex flex-wrap items-center gap-2">
                                {canCancel(item) ? (
                                  <button
                                    type="button"
                                    disabled={busyId !== null}
                                    onClick={() => setCancelTarget(item)}
                                    className="min-h-9 cursor-pointer rounded-xl border border-[#FECDD3] bg-white px-3.5 py-1.5 text-xs font-bold text-[#991B1B] transition hover:bg-[#FDECEF] disabled:opacity-50"
                                  >
                                    {item.status === 'Confirmed' ? 'Hủy đặt chỗ' : 'Hủy yêu cầu'}
                                  </button>
                                ) : null}
                                {awaitingPayment ? (
                                  <>
                                    <button
                                      type="button"
                                      disabled={busyId !== null}
                                      onClick={() => void handleCheckPayment(item)}
                                      className="min-h-9 cursor-pointer rounded-xl border border-[#BFC9C3] bg-white px-3.5 py-1.5 text-xs font-bold text-[#1C2928] transition hover:border-[#174B4A] disabled:opacity-50"
                                    >
                                      Kiểm tra thanh toán
                                    </button>
                                    <button
                                      type="button"
                                      disabled={busyId !== null}
                                      onClick={() => void handlePay(item)}
                                      className="min-h-9 cursor-pointer rounded-xl bg-[#174B4A] px-4 py-1.5 text-xs font-bold text-white transition hover:bg-[#103B39] disabled:opacity-50"
                                    >
                                      {busyId === item.id ? 'Đang xử lý...' : 'Thanh toán ngay'}
                                    </button>
                                  </>
                                ) : null}
                              </div>
                            </div>
                          ) : null}

                          {hasDetails && isExpanded ? (
                            hasSlip ? (
                              <TravelerSlip item={item} syncSignal={syncSignal} onChange={() => setRevision(v => v + 1)} />
                            ) : hasNoShowOps ? (
                              <ServiceOps
                                role="traveler"
                                id={item.id}
                                refreshSignal={syncSignal}
                                onChange={() => setRevision(v => v + 1)}
                                onReload={() => setRevision(v => v + 1)}
                              />
                            ) : null
                          ) : null}
                        </article>
                      );
                    });
                  })()}

                  {hasMore ? (
                    <div className="pt-2 text-center">
                      <button
                        type="button"
                        disabled={loadingMore}
                        onClick={loadMore}
                        className="rounded-xl border border-[#BFC9C3] bg-white px-5 py-2.5 text-sm font-bold text-[#1C2928] hover:border-[#174B4A] disabled:opacity-50"
                      >
                        {loadingMore ? 'Đang tải...' : 'Tải thêm yêu cầu'}
                      </button>
                    </div>
                  ) : null}
                </>
              )}
            </>
          )}
        </div>
      {cancelTarget ? (
        <ConfirmationDialog
          title={`Hủy ${cancelTarget.requestCode} · ${cancelTarget.serviceName}?`}
          pending={busyId === cancelTarget.id}
          onCancel={() => setCancelTarget(null)}
          onConfirm={() => void handleCancel(cancelTarget)}
          confirmLabel="Xác nhận hủy"
          cancelLabel="Giữ lại"
          pendingLabel="Đang hủy..."
          variant="danger"
        >
          {(cancelTarget.amountPaid ?? 0) > 0 ? (
            <>
              <p>
                Bạn đã thanh toán {formatVnd(cancelTarget.amountPaid ?? 0)}. Hủy lúc này{' '}
                <strong>
                  {(cancelTarget.cancelRefundAmount ?? 0) > 0
                    ? `bạn được hoàn ${formatVnd(cancelTarget.cancelRefundAmount ?? 0)}`
                    : 'bạn không được hoàn tiền'}
                </strong>
                .{(cancelTarget.cancelRefundAmount ?? 0) > 0 && ' Nhà cung cấp sẽ chuyển khoản hoàn cho bạn.'}
              </p>
              <p>
                Phần tiền đặt dịch vụ không được hoàn {formatVnd(Math.max(0, (cancelTarget.amountPaid ?? 0) - (cancelTarget.refundAmount ?? 0) - (cancelTarget.cancelRefundAmount ?? 0)))}.
                {(cancelTarget.refundAmount ?? 0) > 0 && ' Khoản hoàn đã phát sinh trước đó được theo dõi riêng.'}
              </p>
              <p>{SERVICE_REFUND_POLICY_NOTICE}</p>
            </>
          ) : (
            <p>Yêu cầu sẽ kết thúc và chỗ được trả lại cho nhà cung cấp. Bạn chưa thanh toán nên không có khoản hoàn.</p>
          )}
        </ConfirmationDialog>
      ) : null}
      {suggestionTarget ? (
        <ConfirmationDialog
          title={suggestionTarget.answer === 'accept' ? 'Đặt lại vào giờ đề xuất' : 'Không nhận giờ đề xuất'}
          pending={busyId !== null}
          onCancel={() => setSuggestionTarget(null)}
          onConfirm={() => answerSuggestion(suggestionTarget.item, suggestionTarget.answer)}
          confirmLabel={suggestionTarget.answer === 'accept' ? 'Đồng ý và tạo đơn mới' : 'Không nhận giờ này'}
        >
          <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1">
            <dt>Giờ cũ</dt><dd>{formatVietnamDateTime(suggestionTarget.item.startsAt)} · {formatVnd(suggestionTarget.item.estimatedAmount)}</dd>
            <dt>Giờ đề xuất</dt><dd><strong>{formatVietnamDateTime(suggestionTarget.item.suggestedStartAtUtc ?? '')}</strong>
              {suggestionTarget.item.suggestedAmount != null ? ` · ${formatVnd(suggestionTarget.item.suggestedAmount)}` : ''}</dd>
            {suggestionTarget.item.suggestedAmount != null ? <><dt>Chênh lệch</dt>
              <dd>{suggestionTarget.item.suggestedAmount >= suggestionTarget.item.estimatedAmount ? '+' : '−'}{formatVnd(Math.abs(suggestionTarget.item.suggestedAmount - suggestionTarget.item.estimatedAmount))}</dd></> : null}
            <dt>Hạn trả lời</dt><dd>{formatVietnamDateTime(suggestionTarget.item.suggestionValidUntilUtc ?? '')}</dd>
          </dl>
          <p>{suggestionTarget.answer === 'accept'
            ? 'Đơn mới được nhà cung cấp xác nhận ngay. Nếu giá hoặc chỗ trống thay đổi trước khi bạn đồng ý, hệ thống sẽ báo để bạn xem lại.'
            : 'Nhà cung cấp sẽ được thông báo. Yêu cầu cũ vẫn ở trạng thái bị từ chối.'}</p>
        </ConfirmationDialog>
      ) : null}
    </>
  );
}

function TravelerSlip({ item, syncSignal, onChange }: { item: TravelerServiceBookingItem; syncSignal: number; onChange: () => void }) {
  const [state, set] = useState<import('./ServiceOps').UseState>();
  const [recordRevision, reloadRecord] = useState(0);
  const [changeRevision, reloadChanges] = useState(0);
  const [activeTab, setActiveTab] = useState<'slip' | 'ops' | 'changes'>('slip');
  const [changesSummary, setChangesSummary] = useState<ServiceChangesSummary | null>(null);

  const showOps = ['Confirmed', 'Completed'].includes(item.status) && Boolean(item.hasServiceUse);
  const showChanges = item.status === 'Confirmed' && Boolean(item.hasServiceUse);
  const showChangesTab = showChanges && (changesSummary === null || changesSummary.hasContent);
  const resolvedTab: 'slip' | 'ops' | 'changes' =
    activeTab === 'ops' && !showOps
      ? 'slip'
      : activeTab === 'changes' && !showChangesTab
        ? 'slip'
        : activeTab;

  const opsNeedsAttention = Boolean(
    state &&
      (state.issue || ['Receipt', 'Condition', 'Bill', 'Payment', 'Refund', 'Correct'].includes(state.stage)),
  );
  const changesPendingCount = changesSummary?.pendingForMe ?? 0;

  return (
    <div className="mt-3.5 space-y-3 rounded-xl border border-[#DCE2DD] bg-[#FAFBF9] p-3 sm:p-4">
      {(showOps || showChangesTab) && (
        <div
          role="tablist"
          aria-label={`Chi tiết ${item.requestCode}`}
          className="flex flex-wrap items-center gap-1.5 rounded-xl border border-[#DCE2DD] bg-white p-1"
        >
          <button
            type="button"
            role="tab"
            aria-selected={resolvedTab === 'slip'}
            onClick={() => setActiveTab('slip')}
            className={`inline-flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition ${
              resolvedTab === 'slip'
                ? 'bg-[#174B4A] text-white shadow-2xs'
                : 'text-[#5B6E69] hover:bg-[#F7F5EF] hover:text-[#1C2928]'
            }`}
          >
            <span className="material-symbols-outlined text-[15px]" aria-hidden="true">receipt_long</span>
            <span>Phiếu xác nhận</span>
          </button>

          {showOps && (
            <button
              type="button"
              role="tab"
              aria-selected={resolvedTab === 'ops'}
              onClick={() => setActiveTab('ops')}
              className={`inline-flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                resolvedTab === 'ops'
                  ? 'bg-[#174B4A] text-white shadow-2xs'
                  : 'text-[#5B6E69] hover:bg-[#F7F5EF] hover:text-[#1C2928]'
              }`}
            >
              <span className="material-symbols-outlined text-[15px]" aria-hidden="true">assignment</span>
              <span>Biên bản dịch vụ</span>
              {opsNeedsAttention && (
                <span className="rounded-full bg-[#FEF3E2] px-1.5 py-0.5 text-[10px] font-extrabold text-[#92400E]">
                  Cần xử lý
                </span>
              )}
            </button>
          )}

          {showChangesTab && (
            <button
              type="button"
              role="tab"
              aria-selected={resolvedTab === 'changes'}
              onClick={() => setActiveTab('changes')}
              className={`inline-flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                resolvedTab === 'changes'
                  ? 'bg-[#174B4A] text-white shadow-2xs'
                  : 'text-[#5B6E69] hover:bg-[#F7F5EF] hover:text-[#1C2928]'
              }`}
            >
              <span className="material-symbols-outlined text-[15px]" aria-hidden="true">published_with_changes</span>
              <span>Thay đổi đơn</span>
              {changesPendingCount > 0 ? (
                <span className="rounded-full bg-[#FEF3E2] px-1.5 py-0.5 text-[10px] font-extrabold text-[#92400E]">
                  {changesPendingCount} chờ trả lời
                </span>
              ) : changesSummary && changesSummary.totalCount > 0 ? (
                <span
                  className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold ${
                    resolvedTab === 'changes' ? 'bg-white/20 text-white' : 'bg-[#F2EFE6] text-[#3B4E4A]'
                  }`}
                >
                  {changesSummary.totalCount}
                </span>
              ) : null}
            </button>
          )}
        </div>
      )}

      {resolvedTab === 'slip' && (opsNeedsAttention || changesPendingCount > 0) && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#FDE68A] bg-[#FEF3E2] px-3 py-2 text-xs text-[#92400E]">
          <span className="font-semibold">
            {opsNeedsAttention
              ? 'Biên bản dịch vụ đang cần bạn kiểm tra hoặc xác nhận.'
              : `Có ${changesPendingCount} đề xuất thay đổi đơn đang chờ bạn phản hồi.`}
          </span>
          <button
            type="button"
            onClick={() => setActiveTab(opsNeedsAttention ? 'ops' : 'changes')}
            className="cursor-pointer font-extrabold underline underline-offset-2 hover:text-[#78350F]"
          >
            {opsNeedsAttention ? 'Mở Biên bản dịch vụ →' : 'Mở Thay đổi đơn →'}
          </button>
        </div>
      )}

      <div className={resolvedTab === 'slip' ? '' : 'hidden'}>
        <ServiceConfirmationSlip item={item} useStateData={state} embedded />
      </div>

      {showOps && (
        <div className={resolvedTab === 'ops' ? '[&>section]:my-0' : 'hidden'}>
          <ServiceOps
            role="traveler"
            id={item.id}
            refreshSignal={syncSignal + recordRevision}
            onChange={() => { reloadChanges(v => v + 1); onChange(); }}
            onReload={() => { reloadChanges(v => v + 1); onChange(); }}
            onState={set}
          />
        </div>
      )}

      {showChanges && (
        <div className={resolvedTab === 'changes' ? '[&>section]:my-0' : 'hidden'}>
          <ServiceChanges
            role="traveler"
            id={item.id}
            refreshSignal={syncSignal + changeRevision}
            onSummaryChange={setChangesSummary}
            onChanged={() => { set(undefined); reloadRecord(v => v + 1); onChange(); }}
            onReload={() => { reloadRecord(v => v + 1); onChange(); }}
          />
        </div>
      )}
    </div>
  );
}
