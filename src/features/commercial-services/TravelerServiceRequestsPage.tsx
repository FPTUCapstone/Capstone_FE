'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';

import { ConfirmationDialog } from '@/components/ui/ConfirmationDialog';
import { useWebSession } from '@/features/auth/session/useWebSession';
import {
  getRoleDisplayLabel,
  getWorkspaceActionMeta,
} from '@/features/auth/routing/roleNavigation';
import { ROUTES } from '@/lib/routes';

import {
  cancelTravelerServiceBooking,
  completeMockServicePayment,
  createTravelerServicePayment,
  formatVietnamDateTime,
  formatVnd,
  listTravelerServiceBookings,
  resolveServiceCheckout,
  SERVICE_BOOKING_STATUS_LABELS,
  SERVICE_REFUND_POLICY_NOTICE,
  syncTravelerServicePayment,
  type CommercialCategory,
  type ServicePaymentState,
  type TravelerServiceBookingItem,
} from './commercialServiceApi';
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

type CategoryFilter = 'all' | CommercialCategory | 'Hotel';
type Notice = { tone: 'ok' | 'warn'; text: string };

const CATEGORY_LABELS: Record<CategoryFilter, string> = {
  all: 'Tất cả',
  Vehicle: 'Thuê xe',
  Restaurant: 'Nhà hàng',
  Hotel: 'Lưu trú',
};

const CANCELLED_BY_LABELS: Record<string, string> = {
  Traveler: 'bạn',
  Provider: 'nhà cung cấp',
  System: 'hệ thống',
};

function paymentOutcomeNotice(state: ServicePaymentState): Notice {
  if (state.refundStatus === 'Pending') {
    return { tone: 'warn', text: 'Đã nhận tiền nhưng đặt chỗ không còn hiệu lực. Nhà cung cấp sẽ hoàn tiền cho bạn.' };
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

export function TravelerServiceRequestsPage({ itineraryId, paymentReturn }: { itineraryId?: number; paymentReturn?: PaymentReturn }) {
  const session = useWebSession();
  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>('all');
  return <TravelerServiceRequestsContent
    key={JSON.stringify([session.status, session.context?.role, session.context?.userId ?? session.context?.email, itineraryId, categoryFilter])}
    session={session}
    itineraryId={itineraryId}
    paymentReturn={paymentReturn}
    categoryFilter={categoryFilter}
    setCategoryFilter={setCategoryFilter}
  />;
}

function TravelerServiceRequestsContent({ session: { status: sessionStatus, context }, itineraryId, paymentReturn, categoryFilter, setCategoryFilter }: {
  session: ReturnType<typeof useWebSession>; itineraryId?: number; paymentReturn?: PaymentReturn;
  categoryFilter: CategoryFilter;
  setCategoryFilter: (category: CategoryFilter) => void;
}) {
  const [items, setItems] = useState<TravelerServiceBookingItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(false);
  const [error, setError] = useState('');
  const [actionError, setActionError] = useState('');
  const [busyId, setBusyId] = useState<number | null>(null);
  const [cancelTarget, setCancelTarget] = useState<TravelerServiceBookingItem | null>(null);
  const [revision, setRevision] = useState(0);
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

  const requestContext = itineraryId ? `?itineraryId=${itineraryId}` : '';

  useEffect(() => {
    if (sessionStatus !== 'authenticated' || context?.role !== 'Traveler') return;

    const controller = new AbortController();

    listTravelerServiceBookings({
      category: categoryFilter === 'all' ? undefined : categoryFilter,
      itineraryId,
      signal: controller.signal,
    })
      .then((list) => {
        if (controller.signal.aborted) return;
        setItems(list);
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
  }, [sessionStatus, context?.role, categoryFilter, itineraryId, revision]);

  async function loadMore() {
    if (loadingMore || !hasMore || items.length === 0) return;
    setLoadingMore(true);
    try {
      const next = await listTravelerServiceBookings({
        beforeId: items.at(-1)?.id,
        category: categoryFilter === 'all' ? undefined : categoryFilter,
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
      const receipt = await cancelTravelerServiceBooking(item.id);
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

  return (
    <div className="min-h-screen bg-[#F7F5EF]">
      <TravelServicesTabs active={categoryFilter === 'Restaurant' ? 'Restaurant' : 'Vehicle'} itineraryId={itineraryId} />

      <main className="mx-auto max-w-5xl px-4 py-8 sm:px-6 lg:px-8">
        {paymentNotice && (
          <p
            role="status"
            className={`mb-4 rounded-xl border px-4 py-3 text-sm font-semibold ${paymentNotice.tone === 'ok'
              ? 'border-[#A7F3D0] bg-[#E6F7F0] text-[#065F46]'
              : 'border-[#FDE68A] bg-[#FEF3E2] text-[#92400E]'}`}
          >
            {paymentNotice.text}
          </p>
        )}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-extrabold text-[#1C2928]">Yêu cầu đặt dịch vụ của tôi</h1>
            <p className="mt-1 text-sm text-[#5B6E69]">
              Theo dõi xác nhận, thanh toán và hoàn tiền cho các yêu cầu Thuê xe, Nhà hàng và Lưu trú.
            </p>
          </div>
          <Link
            href={`/stays/requests${requestContext}`}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#C2D6CC] bg-[#E8F0EA] px-4 py-2 text-xs font-bold text-[#174B4A] hover:bg-[#DAE8DF]"
          >
            <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
              hotel
            </span>
            Xem yêu cầu hỏi phòng Lưu trú
          </Link>
        </div>

        <div className="mt-5 flex flex-wrap gap-2">
          {(['all', 'Vehicle', 'Restaurant', 'Hotel'] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setCategoryFilter(tab)}
              className={
                categoryFilter === tab
                  ? 'rounded-xl bg-[#174B4A] px-3.5 py-2 text-xs font-bold text-white'
                  : 'rounded-xl border border-[#DCE2DD] bg-white px-3.5 py-2 text-xs font-semibold text-[#1C2928] hover:border-[#174B4A]'
              }
            >
              {CATEGORY_LABELS[tab]}
            </button>
          ))}
        </div>

        <div className="mt-6 space-y-4">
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
                href={`${ROUTES.signIn}?returnUrl=${encodeURIComponent(`/services/requests${requestContext}`)}`}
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
                    Chưa có yêu cầu đặt dịch vụ nào
                  </h2>
                  <p className="mt-1 text-sm text-[#5B6E69]">
                    Khám phá dịch vụ thuê xe, nhà hàng hoặc lưu trú để gửi yêu cầu giữ chỗ cho chuyến đi.
                  </p>
                </div>
              ) : (
                <>
                  {items.map((item) => {
                    const isVehicle = item.serviceCategory === 'Vehicle';
                    const isHotel = item.serviceCategory === 'Hotel';
                    const awaitingPayment = item.status === 'AwaitingPayment' && (item.amountDueOnline ?? 0) > 0;
                    const prepaid = (item.amountDueOnline ?? 0) > 0;
                    return (
                      <article key={item.id} className={`${SURFACE_CARD} p-5`}>
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div>
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-xs font-extrabold text-[#174B4A]">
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
                          </div>
                          <StatusPill status={item.status} />
                        </div>

                        <dl className="mt-3 grid gap-2 text-xs text-[#5B6E69] sm:grid-cols-3">
                          <div>
                            <dt className="font-semibold text-[#1C2928]">
                              {isVehicle ? 'Thời gian thuê' : 'Thời gian đến'}
                            </dt>
                            <dd>
                              {formatVietnamDateTime(item.startsAt)}
                              {item.endsAt ? ` → ${formatVietnamDateTime(item.endsAt)}` : ''}
                            </dd>
                          </div>
                          <div>
                            <dt className="font-semibold text-[#1C2928]">
                              {isVehicle ? 'Số lượng xe' : isHotel ? 'Số phòng' : 'Số khách / suất'}
                            </dt>
                            <dd>{item.quantity}</dd>
                          </div>
                          <div>
                            <dt className="font-semibold text-[#1C2928]">
                              {item.actualAmount != null ? 'Chi phí thực tế' : prepaid ? 'Tổng tiền' : 'Ước tính'}
                            </dt>
                            <dd className="font-bold text-[#174B4A]">
                              {formatVnd(item.actualAmount ?? item.estimatedAmount)}
                            </dd>
                          </div>
                        </dl>

                        {item.status === 'PendingConfirmation' && item.responseDeadlineUtc ? (
                          <p className="mt-2 text-xs font-medium text-[#92400E]">
                            Nhà cung cấp cần phản hồi trước {formatVietnamDateTime(item.responseDeadlineUtc)}.
                          </p>
                        ) : null}

                        {awaitingPayment ? (
                          <p className="mt-2 text-xs font-medium text-[#92400E]">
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
                          <p className="mt-2 text-xs font-medium text-[#92400E]">
                            Đối tác đang hoàn {formatVnd(item.refundAmount ?? 0)} cho bạn.
                          </p>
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

                        {item.status === 'Cancelled' && item.cancelledBy ? (
                          <p className="mt-2 text-xs text-[#5B6E69]">
                            Đã hủy bởi {CANCELLED_BY_LABELS[item.cancelledBy] ?? item.cancelledBy}.
                            {item.cancellationReason ? ` Lý do: ${item.cancellationReason}` : ''}
                          </p>
                        ) : null}

                        {item.itineraryId || canCancel(item) || awaitingPayment ? (
                        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[#EFF2F0] pt-3">
                          <div className="flex flex-wrap gap-2">
                            {item.itineraryId ? (
                              <Link
                                href={`/itinerary/${item.itineraryId}`}
                                className="text-xs font-bold text-[#174B4A] hover:underline"
                              >
                                Mở lịch trình #{item.itineraryId}
                              </Link>
                            ) : null}
                          </div>

                          <div className="flex flex-wrap items-center gap-2">
                            {canCancel(item) ? (
                              <button
                                type="button"
                                disabled={busyId !== null}
                                onClick={() => setCancelTarget(item)}
                                className="min-h-10 rounded-xl border border-[#FECDD3] bg-white px-3.5 py-1.5 text-xs font-bold text-[#991B1B] hover:bg-[#FDECEF] disabled:opacity-50"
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
                                  className="min-h-10 rounded-xl border border-[#BFC9C3] bg-white px-3.5 py-1.5 text-xs font-bold text-[#1C2928] hover:border-[#174B4A] disabled:opacity-50"
                                >
                                  Kiểm tra thanh toán
                                </button>
                                <button
                                  type="button"
                                  disabled={busyId !== null}
                                  onClick={() => void handlePay(item)}
                                  className="min-h-10 rounded-xl bg-[#174B4A] px-4 py-1.5 text-xs font-bold text-white hover:bg-[#103B39] disabled:opacity-50"
                                >
                                  {busyId === item.id ? 'Đang xử lý...' : 'Thanh toán ngay'}
                                </button>
                              </>
                            ) : null}
                          </div>
                        </div>
                        ) : null}
                      </article>
                    );
                  })}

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
      </main>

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
                . Nhà cung cấp sẽ chuyển khoản hoàn cho bạn.
              </p>
              <p>{SERVICE_REFUND_POLICY_NOTICE}</p>
            </>
          ) : (
            <p>Yêu cầu sẽ kết thúc và chỗ được trả lại cho nhà cung cấp. Bạn chưa thanh toán nên không có khoản hoàn.</p>
          )}
        </ConfirmationDialog>
      ) : null}
    </div>
  );
}
