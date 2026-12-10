'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';

import { useWebSession } from '@/features/auth/session/useWebSession';
import {
  getRoleDisplayLabel,
  getWorkspaceActionMeta,
} from '@/features/auth/routing/roleNavigation';
import { ROUTES } from '@/lib/routes';

import {
  cancelTravelerServiceBooking,
  formatVietnamDateTime,
  formatVnd,
  listTravelerServiceBookings,
  SERVICE_BOOKING_STATUS_LABELS,
  syncTravelerServicePayment,
  type CommercialCategory,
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

export type PaymentReturn = { result: 'return' | 'cancelled'; bookingId: number };

export function TravelerServiceRequestsPage({ itineraryId, paymentReturn }: { itineraryId?: number; paymentReturn?: PaymentReturn }) {
  const session = useWebSession();
  const [categoryFilter, setCategoryFilter] = useState<'all' | CommercialCategory>('all');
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
  categoryFilter: 'all' | CommercialCategory;
  setCategoryFilter: (category: 'all' | CommercialCategory) => void;
}) {
  const [items, setItems] = useState<TravelerServiceBookingItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(false);
  const [error, setError] = useState('');
  const [cancellingId, setCancellingId] = useState<number | null>(null);
  const [revision, setRevision] = useState(0);
  const [paymentNotice, setPaymentNotice] = useState<{ tone: 'ok' | 'warn'; text: string } | null>(
    paymentReturn?.result === 'cancelled'
      ? { tone: 'warn', text: 'Bạn đã hủy thanh toán. Yêu cầu vẫn được giữ đến hạn thanh toán; hãy hoàn tất thanh toán trong ứng dụng TripMate.' }
      : null,
  );

  // Back from the payOS checkout: ask the backend to confirm the payment once, then show the real outcome.
  useEffect(() => {
    if (paymentReturn?.result !== 'return' || sessionStatus !== 'authenticated' || context?.role !== 'Traveler') return;
    let cancelled = false;
    syncTravelerServicePayment(paymentReturn.bookingId)
      .then((state) => {
        if (cancelled) return;
        setPaymentNotice(state.paymentStatus === 'Paid' || state.paymentStatus === 'DepositPaid'
          ? { tone: 'ok', text: 'Thanh toán thành công. Đặt chỗ của bạn đã được xác nhận.' }
          : { tone: 'warn', text: 'Chưa nhận được xác nhận thanh toán. Nếu bạn đã chuyển tiền, hệ thống sẽ tự ghi nhận trong ít phút; hãy tải lại trang sau đó.' });
        setRevision((value) => value + 1);
      })
      .catch((err: Error) => {
        if (cancelled) return;
        setPaymentNotice({ tone: 'warn', text: `Chưa kiểm tra được thanh toán: ${errorText(err, 'vui lòng tải lại trang sau ít phút.')}` });
      });
    return () => { cancelled = true; };
  }, [paymentReturn?.result, paymentReturn?.bookingId, sessionStatus, context?.role]);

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

  async function handleCancel(item: TravelerServiceBookingItem) {
    if (cancellingId !== null) return;
    setCancellingId(item.id);
    setError('');
    try {
      await cancelTravelerServiceBooking(item.id);
      setItems((prev) =>
        prev.map((row) => (row.id === item.id ? { ...row, status: 'Cancelled' } : row))
      );
    } catch (err) {
      setError(errorText(err, 'Không thể hủy yêu cầu. Vui lòng tải lại.'));
    } finally {
      setCancellingId(null);
    }
  }

  return (
    <div className="min-h-screen bg-[#F7F5EF]">
      <TravelServicesTabs active={categoryFilter === 'Restaurant' ? 'Restaurant' : 'Vehicle'} itineraryId={itineraryId} />

      <main className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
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
              Theo dõi trạng thái xác nhận từ nhà cung cấp cho các yêu cầu Thuê xe và Đặt bàn nhà hàng.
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
          {(['all', 'Vehicle', 'Restaurant'] as const).map((tab) => (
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
              {tab === 'all' ? 'Tất cả' : tab === 'Vehicle' ? 'Thuê xe' : 'Nhà hàng'}
            </button>
          ))}
        </div>

        <div className="mt-6 space-y-4">
          {sessionStatus === 'unauthenticated' ? (
            <div className={`${SURFACE_CARD} p-8 text-center`}>
              <p className="text-sm font-bold text-[#1C2928]">
                Vui lòng đăng nhập tài khoản Du khách để xem các yêu cầu dịch vụ của bạn.
              </p>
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
              {error ? (
                <div className="rounded-2xl border border-[#FECDD3] bg-[#FDECEF] p-4 text-sm font-semibold text-[#991B1B]">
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
                    Khám phá dịch vụ thuê xe hoặc nhà hàng để gửi yêu cầu giữ chỗ cho chuyến đi.
                  </p>
                </div>
              ) : (
                <>
                  {items.map((item) => {
                    const isVehicle = item.serviceCategory === 'Vehicle';
                    const isHotel = item.serviceCategory === 'Hotel';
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
                              {item.actualAmount != null ? 'Chi phí thực tế' : 'Ước tính'}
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

                        {item.status === 'AwaitingPayment' && (item.amountDueOnline ?? 0) > 0 ? (
                          <p className="mt-2 text-xs font-medium text-[#92400E]">
                            Cần thanh toán {formatVnd(item.amountDueOnline ?? 0)}
                            {item.paymentDeadline ? ` trước ${formatVietnamDateTime(item.paymentDeadline)}` : ''}. Việc thanh toán thực hiện trên ứng dụng TripMate.
                          </p>
                        ) : null}

                        {item.refundStatus === 'Pending' ? (
                          <p className="mt-2 text-xs font-medium text-[#92400E]">
                            Đối tác đang hoàn {formatVnd(item.refundAmount ?? 0)} cho bạn.
                          </p>
                        ) : item.refundStatus === 'Completed' ? (
                          <p className="mt-2 text-xs font-medium text-[#065F46]">
                            Đã hoàn {formatVnd(item.refundAmount ?? 0)} cho bạn.
                          </p>
                        ) : null}

                        {item.rejectionReason ? (
                          <div className="mt-3 rounded-xl border border-[#FECDD3] bg-[#FDECEF] px-3 py-2 text-xs text-[#991B1B]">
                            <strong>Lý do từ chối:</strong> {item.rejectionReason}
                          </div>
                        ) : null}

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

                          {item.status === 'PendingConfirmation' ? (
                            <button
                              type="button"
                              disabled={cancellingId !== null}
                              onClick={() => handleCancel(item)}
                              className="rounded-xl border border-[#FECDD3] bg-white px-3.5 py-1.5 text-xs font-bold text-[#991B1B] hover:bg-[#FDECEF] disabled:opacity-50"
                            >
                              {cancellingId === item.id ? 'Đang hủy...' : 'Hủy yêu cầu'}
                            </button>
                          ) : null}
                        </div>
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
    </div>
  );
}
