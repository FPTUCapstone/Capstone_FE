'use client';

import Link from 'next/link';
import { useEffect, useMemo, useState, type FormEvent } from 'react';

import { useWebSession } from '@/features/auth/session/useWebSession';
import {
  getRoleDisplayLabel,
  getWorkspaceActionMeta,
} from '@/features/auth/routing/roleNavigation';
import { ROUTES } from '@/lib/routes';

import {
  calculateVehicleBillingDays,
  CommercialServiceApiError,
  formatVietnamDateKey,
  formatVietnamDateTime,
  formatVietnamTimeOnly,
  formatVnd,
  getCommercialServiceAvailability,
  getCommercialServiceDetail,
  isAvailabilityUnavailableError,
  isValidContactEmail,
  isValidContactPhone,
  PRICE_UNIT_LABELS,
  SERVICE_REFUND_POLICY_NOTICE,
  servicePaymentNotice,
  submitCommercialBookingRequest,
  type CommercialServiceDetail,
  type CommercialServiceSlot,
  type CommercialServiceSubmission,
} from './commercialServiceApi';
import { TRAVEL_SERVICE_CONTAINER } from './TravelServiceCatalogUi';
import { TravelServicesTabs, type TravelServiceTab } from './TravelServicesTabs';
import { errorText } from '@/lib/vietnameseText';

const SURFACE_CARD =
  'rounded-2xl border border-[#DCE2DD] bg-white shadow-[0_4px_20px_-2px_rgba(0,21,42,0.045)]';
const INPUT_CLASS =
  'mt-1.5 block w-full rounded-xl border border-[#BFC9C3] bg-white px-3.5 py-2.5 text-sm text-[#1C2928] placeholder:text-[#7C8E89] transition focus:border-[#174B4A] focus:outline-none focus:ring-3 focus:ring-[#174B4A]/10';
const BTN_PRIMARY =
  'inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#174B4A] px-5 py-3 text-sm font-bold text-white transition hover:bg-[#103B39] disabled:cursor-not-allowed disabled:opacity-50';

const RESTAURANT_QUICK_NOTES = [
  'Ăn chay',
  'Dị ứng hải sản',
  'Cần ghế trẻ em',
  'Ưu tiên phòng riêng (nếu còn)',
  'Bàn gần cửa sổ / yên tĩnh',
];

function addHoursToLocalInput(iso: string, hoursToAdd: number): string {
  const base = new Date(iso);
  if (Number.isNaN(base.getTime())) return '';
  const target = new Date(base.getTime() + hoursToAdd * 3_600_000);
  const parts = new Intl.DateTimeFormat('en-CA', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
    timeZone: 'Asia/Ho_Chi_Minh',
  }).formatToParts(target);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? '00';
  const hour = get('hour') === '24' ? '00' : get('hour');
  return `${get('year')}-${get('month')}-${get('day')}T${hour}:${get('minute')}`;
}

function vietnamLocalInputToIso(localValue: string): string | null {
  if (!localValue || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(localValue)) return null;
  const parsed = new Date(`${localValue.slice(0, 16)}:00+07:00`);
  return Number.isNaN(parsed.getTime()) ? null : parsed.toISOString();
}

export function CommercialServiceDetailBooking({ serviceId, itineraryId }: { serviceId: number; itineraryId?: number }) {
  const session = useWebSession();
  return <CommercialServiceDetailBookingContent
    key={JSON.stringify([serviceId, itineraryId, session.context?.role, session.context?.userId ?? session.context?.email])}
    serviceId={serviceId}
    itineraryId={itineraryId}
    session={session}
  />;
}

function CommercialServiceDetailBookingContent({ serviceId, itineraryId, session }: {
  serviceId: number;
  itineraryId?: number;
  session: ReturnType<typeof useWebSession>;
}) {
  const { status: sessionStatus, context } = session;
  const [detail, setDetail] = useState<CommercialServiceDetail | null>(null);
  const [slots, setSlots] = useState<CommercialServiceSlot[]>([]);
  const [loading, setLoading] = useState(true);
  const [slotsLoading, setSlotsLoading] = useState(false);
  const [error, setError] = useState('');
  const [serviceUnavailable, setServiceUnavailable] = useState(false);

  const [selectedDateKey, setSelectedDateKey] = useState('');
  const [selectedSlot, setSelectedSlot] = useState<CommercialServiceSlot | null>(null);
  const [returnLocal, setReturnLocal] = useState('');
  const [quantity, setQuantity] = useState(1);
  const [contactName, setContactName] = useState('');
  const [contactPhone, setContactPhone] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [specialRequest, setSpecialRequest] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [receipt, setReceipt] = useState<CommercialServiceSubmission | null>(null);

  const loadAvailability = async (id: number, signal?: AbortSignal) => {
    setSlotsLoading(true);
    try {
      const list = await getCommercialServiceAvailability(id, signal);
      const openSlots = list.filter((s) => s.remainingQuantity > 0);
      setSlots(openSlots);
      const firstDate = openSlots[0] ? formatVietnamDateKey(openSlots[0].startsAt) : '';
      setSelectedDateKey((curr) =>
        curr && openSlots.some((s) => formatVietnamDateKey(s.startsAt) === curr) ? curr : firstDate
      );
      setSelectedSlot(null);
    } catch (err) {
      if (isAvailabilityUnavailableError(err)) {
        setServiceUnavailable(true);
      }
      setSlots([]);
    } finally {
      setSlotsLoading(false);
    }
  };

  useEffect(() => {
    const controller = new AbortController();

    getCommercialServiceDetail(serviceId, controller.signal)
      .then((data) => {
        if (controller.signal.aborted) return;
        setDetail(data);
        setLoading(false);
        return loadAvailability(serviceId, controller.signal);
      })
      .catch((err: Error) => {
        if (!controller.signal.aborted) {
          setError(errorText(err, 'Không thể tải thông tin dịch vụ. Vui lòng thử lại.'));
          setLoading(false);
        }
      });

    return () => controller.abort();
  }, [serviceId]);

  const groupedDates = useMemo(() => {
    const map = new Map<string, CommercialServiceSlot[]>();
    for (const slot of slots) {
      const key = formatVietnamDateKey(slot.startsAt);
      const arr = map.get(key) ?? [];
      arr.push(slot);
      map.set(key, arr);
    }
    return Array.from(map.entries());
  }, [slots]);

  const slotsForSelectedDate = useMemo(
    () => groupedDates.find(([date]) => date === selectedDateKey)?.[1] ?? [],
    [groupedDates, selectedDateKey]
  );

  const isVehicle = detail?.category === 'Vehicle';
  const isRestaurant = detail?.category === 'Restaurant';
  const isPrepaid = detail?.paymentPolicy === 'Full';
  const returnIso = useMemo(
    () => (isVehicle ? vietnamLocalInputToIso(returnLocal) : null),
    [isVehicle, returnLocal]
  );

  const billingDays = useMemo(() => {
    if (!isVehicle || !selectedSlot || detail?.priceUnit !== 'PerDay') return 1;
    return calculateVehicleBillingDays(selectedSlot.startsAt, returnIso);
  }, [isVehicle, selectedSlot, detail?.priceUnit, returnIso]);

  const estimatedTotal = useMemo(() => {
    if (!detail) return 0;
    return detail.priceAmount * quantity * billingDays;
  }, [detail, quantity, billingDays]);

  function selectSlot(slot: CommercialServiceSlot) {
    setSelectedSlot(slot);
    setQuantity((q) => Math.min(Math.max(1, q), slot.remainingQuantity));
    setSubmitError('');
    if (isVehicle) {
      setReturnLocal(addHoursToLocalInput(slot.startsAt, 12));
    }
  }

  function appendQuickNote(tag: string) {
    setSpecialRequest((prev) => {
      if (prev.includes(tag)) return prev;
      const next = prev.trim() ? `${prev.trim()}; ${tag}` : tag;
      return next.slice(0, 1000);
    });
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!detail || !selectedSlot || submitting || !context) return;
    setSubmitError('');

    if (!contactName.trim() || contactName.trim().length > 150) {
      setSubmitError('Vui lòng nhập họ tên người liên hệ (tối đa 150 ký tự).');
      return;
    }
    if (!isValidContactPhone(contactPhone)) {
      setSubmitError('Số điện thoại không hợp lệ (cần 8–15 chữ số).');
      return;
    }
    if (!isValidContactEmail(contactEmail)) {
      setSubmitError('Địa chỉ email không hợp lệ.');
      return;
    }
    if (isVehicle) {
      if (!returnIso) {
        setSubmitError('Vui lòng chọn ngày và giờ trả xe.');
        return;
      }
      const durationMs = Date.parse(returnIso) - Date.parse(selectedSlot.startsAt);
      if (durationMs < 3_600_000 || durationMs > 30 * 86_400_000) {
        setSubmitError('Thời lượng thuê xe phải từ 1 giờ đến tối đa 30 ngày.');
        return;
      }
    }

    setSubmitting(true);
    try {
      const submission = await submitCommercialBookingRequest(
        context.userId ?? context.email ?? 'traveler',
        {
          serviceId: detail.id,
          startsAt: selectedSlot.startsAt,
          endsAt: isVehicle ? returnIso : null,
          quantity,
          contactName: contactName.trim(),
          contactPhone: contactPhone.trim(),
          contactEmail: contactEmail.trim().toLowerCase(),
          specialRequest: specialRequest.trim() || null,
          itineraryId: itineraryId ?? null,
        }
      );
      setReceipt(submission);
    } catch (err) {
      const apiErr = err instanceof CommercialServiceApiError ? err : null;
      setSubmitError(errorText(err, 'Không thể gửi yêu cầu.'));
      if (apiErr && (apiErr.status === 409 || apiErr.errorCode === 'MSG70' || apiErr.errorCode === 'MSG71' || apiErr.errorCode === 'MSG75')) {
        if (apiErr.errorCode === 'MSG75') setServiceUnavailable(true);
        await loadAvailability(detail.id);
      }
    } finally {
      setSubmitting(false);
    }
  }

  const activeTab: TravelServiceTab = isRestaurant ? 'Restaurant' : 'Vehicle';
  const signInHref = `${ROUTES.signIn}?returnUrl=${encodeURIComponent(
    itineraryId ? `/services/${serviceId}?itineraryId=${itineraryId}` : `/services/${serviceId}`
  )}`;

  return (
    <div className="min-h-screen bg-[#F7F5EF]">
      <TravelServicesTabs active={activeTab} itineraryId={itineraryId} />

      <main className={`${TRAVEL_SERVICE_CONTAINER} py-8`}>
        <div className="mb-5 flex items-center gap-2 text-xs font-semibold text-[#5B6E69]">
          <Link
            href={itineraryId ? `/services?category=${activeTab}&itineraryId=${itineraryId}` : `/services?category=${activeTab}`}
            className="inline-flex items-center gap-1 hover:text-[#174B4A] hover:underline"
          >
            <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
              arrow_back
            </span>
            Quay lại danh sách {isRestaurant ? 'Nhà hàng' : 'Thuê xe'}
          </Link>
        </div>

        {loading ? (
          <div className="h-96 animate-pulse rounded-2xl border border-[#DCE2DD] bg-white" />
        ) : error || !detail ? (
          <div className="rounded-2xl border border-[#FECDD3] bg-[#FDECEF] p-6 text-sm font-semibold text-[#991B1B]">
            {error || 'Không tìm thấy dịch vụ thương mại này.'}
          </div>
        ) : (
          <div className="grid gap-6 lg:grid-cols-12">
            {/* Left column: Service Information & Disclosures */}
            <section className="space-y-5 lg:col-span-7">
              <div className={`${SURFACE_CARD} overflow-hidden`}>
                {detail.coverImageUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={detail.coverImageUrl}
                    alt={detail.name}
                    className="h-64 w-full object-cover"
                  />
                ) : (
                  <div className="flex h-48 items-center justify-center bg-gradient-to-br from-[#E8F0EA] via-[#F2EFE6] to-[#F7F5EF] text-[#174B4A]">
                    <span className="material-symbols-outlined text-[48px]" aria-hidden="true">
                      {isVehicle ? 'two_wheeler' : 'restaurant'}
                    </span>
                  </div>
                )}

                <div className="p-6">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-full border border-[#C2D6CC] bg-[#E8F0EA] px-3 py-1 text-xs font-bold text-[#174B4A]">
                      {isVehicle ? 'Thuê xe' : 'Đặt bàn nhà hàng'}
                    </span>
                    <span className="text-xs font-bold text-[#5B6E69]">{detail.providerName}</span>
                  </div>

                  <h1 className="mt-2 text-2xl font-extrabold text-[#1C2928]">{detail.name}</h1>

                  {detail.fulfilmentLocationLabel ? (
                    <p className="mt-2 flex items-center gap-1.5 text-sm text-[#5B6E69]">
                      <span className="material-symbols-outlined text-[18px] text-[#174B4A]" aria-hidden="true">
                        location_on
                      </span>
                      {detail.fulfilmentLocationLabel}
                    </p>
                  ) : null}

                  <div className="mt-4 flex flex-wrap items-baseline gap-2 border-y border-[#EFF2F0] py-4">
                    <span className="text-2xl font-extrabold text-[#174B4A]">
                      {formatVnd(detail.priceAmount)}
                    </span>
                    <span className="text-sm font-semibold text-[#5B6E69]">
                      {PRICE_UNIT_LABELS[detail.priceUnit] ?? ''}
                    </span>
                    <span className="ml-auto text-xs font-semibold text-[#5B6E69]">
                      {detail.priceIncludesTax ? 'Đã bao gồm thuế' : 'Chưa bao gồm thuế/phí phát sinh'}
                    </span>
                  </div>

                  {detail.description ? (
                    <p className="mt-4 whitespace-pre-line text-sm leading-relaxed text-[#3B4E4A]">
                      {detail.description}
                    </p>
                  ) : null}

                  {/* Category-specific specifications */}
                  {Object.keys(detail.attributes ?? {}).length > 0 ? (
                    <div className="mt-5">
                      <h2 className="text-xs font-bold uppercase tracking-wide text-[#5B6E69]">
                        {isVehicle ? 'Thông số phương tiện & điều kiện' : 'Thông tin không gian & ẩm thực'}
                      </h2>
                      <dl className="mt-2 grid grid-cols-2 gap-3 rounded-xl border border-[#EFF2F0] bg-[#FBF9F4] p-4 text-sm">
                        {Object.entries(detail.attributes).map(([key, value]) => (
                          <div key={key}>
                            <dt className="text-xs font-semibold text-[#5B6E69]">{key}</dt>
                            <dd className="font-bold text-[#1C2928]">
                              {typeof value === 'boolean' ? (value ? 'Bắt buộc' : 'Không') : String(value ?? '—')}
                            </dd>
                          </div>
                        ))}
                      </dl>
                    </div>
                  ) : null}
                </div>
              </div>

              {/* Operational disclosures */}
              <div className={`${SURFACE_CARD} space-y-4 p-6`}>
                <h2 className="text-base font-extrabold text-[#1C2928]">
                  {isVehicle ? 'Hướng dẫn nhận xe & điều khoản' : 'Lưu ý khi đến nhà hàng & chính sách hủy'}
                </h2>
                {isVehicle && detail.refundableDepositAmount != null ? (
                  <div className="rounded-xl border border-[#EECAB7] bg-[#FDF2EC] p-3.5 text-sm text-[#995436]">
                    <p className="font-bold">
                      Tiền cọc hoàn lại khi trả xe: {formatVnd(detail.refundableDepositAmount)}
                    </p>
                    <p className="mt-1 text-xs">
                      Khoản cọc tách riêng với giá thuê dự kiến và được hoàn trả trực tiếp khi bàn giao xe đúng thỏa thuận.
                    </p>
                  </div>
                ) : null}
                {detail.pickupOrArrivalInstructions ? (
                  <div>
                    <h3 className="text-xs font-bold uppercase tracking-wide text-[#5B6E69]">
                      {isVehicle ? 'Hướng dẫn bàn giao phương tiện' : 'Hướng dẫn nhận bàn'}
                    </h3>
                    <p className="mt-1 text-sm text-[#3B4E4A]">{detail.pickupOrArrivalInstructions}</p>
                  </div>
                ) : null}
                {detail.cancellationPolicySummary ? (
                  <div>
                    <h3 className="text-xs font-bold uppercase tracking-wide text-[#5B6E69]">
                      Chính sách hủy / thay đổi
                    </h3>
                    <p className="mt-1 text-sm text-[#3B4E4A]">{detail.cancellationPolicySummary}</p>
                  </div>
                ) : null}
                {(detail.providerContactPhone || detail.providerContactEmail) ? (
                  <div className="border-t border-[#EFF2F0] pt-3 text-xs text-[#5B6E69]">
                    Liên hệ nhà cung cấp:{' '}
                    <span className="font-semibold text-[#1C2928]">
                      {[detail.providerContactPhone, detail.providerContactEmail].filter(Boolean).join(' · ')}
                    </span>
                  </div>
                ) : null}
              </div>
            </section>

            {/* Right column: Booking Request Form */}
            <aside className="lg:col-span-5">
              <div className={`${SURFACE_CARD} sticky top-24 p-6`}>
                {receipt ? (
                  <div className="space-y-4 text-center">
                    <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-[#E6F7F0] text-[#065F46]">
                      <span className="material-symbols-outlined text-[30px]" aria-hidden="true">
                        check_circle
                      </span>
                    </div>
                    <h2 className="text-xl font-extrabold text-[#1C2928]">
                      Đã gửi yêu cầu {receipt.requestCode}
                    </h2>
                    <span className="inline-flex rounded-full border border-[#FDE68A] bg-[#FEF3E2] px-3 py-1 text-xs font-bold text-[#92400E]">
                      Chờ nhà cung cấp xác nhận (tối đa 24 giờ)
                    </span>
                    <div className="rounded-xl border border-[#C2D6CC] bg-[#E8F0EA] p-4 text-sm">
                      <p className="text-xs font-semibold text-[#5B6E69]">
                        {isPrepaid ? 'Cần thanh toán sau khi được xác nhận' : isVehicle ? 'Giá thuê dự kiến' : 'Ngân sách ăn uống dự kiến'}
                      </p>
                      <p className="mt-1 text-lg font-extrabold text-[#174B4A]">
                        {formatVnd(receipt.estimatedAmount)}
                      </p>
                    </div>
                    <p className="text-xs leading-relaxed text-[#5B6E69]">{servicePaymentNotice(detail)}</p>
                    <div className="flex flex-col gap-2 pt-2">
                      <Link
                        href={itineraryId ? `${ROUTES.serviceRequests}?itineraryId=${itineraryId}` : ROUTES.serviceRequests}
                        className={BTN_PRIMARY}
                      >
                        Theo dõi yêu cầu của tôi
                      </Link>
                      {itineraryId ? (
                        <Link
                          href={`/itinerary/${itineraryId}`}
                          className="rounded-xl border border-[#BFC9C3] bg-white px-4 py-2.5 text-sm font-bold text-[#1C2928] hover:border-[#174B4A]"
                        >
                          Quay lại lịch trình #{itineraryId}
                        </Link>
                      ) : null}
                    </div>
                  </div>
                ) : serviceUnavailable ? (
                  <div className="space-y-3 text-center">
                    <span className="material-symbols-outlined text-[36px] text-[#995436]" aria-hidden="true">
                      event_busy
                    </span>
                    <h2 className="text-base font-extrabold text-[#1C2928]">
                      Dịch vụ tạm ngừng nhận yêu cầu
                    </h2>
                    <p className="text-sm text-[#5B6E69]">
                      Nhà cung cấp vừa đóng lịch nhận đặt mới. Bạn vẫn có thể xem thông tin hoặc chọn dịch vụ khác.
                    </p>
                  </div>
                ) : detail.bookingMode === 'ContactOnly' ? (
                  <div className="space-y-3 text-center">
                    <span className="material-symbols-outlined text-[36px] text-[#995436]" aria-hidden="true">
                      call
                    </span>
                    <h2 className="text-base font-extrabold text-[#1C2928]">Liên hệ trực tiếp để đặt</h2>
                    <p className="text-sm text-[#5B6E69]">
                      Dịch vụ này cần thanh toán trực tuyến nhưng nhà cung cấp chưa sẵn sàng nhận thanh toán trên TripMate.
                    </p>
                    {detail.providerContactPhone || detail.providerContactEmail ? (
                      <p className="text-sm font-bold text-[#1C2928]">
                        {[detail.providerContactPhone, detail.providerContactEmail].filter(Boolean).join(' · ')}
                      </p>
                    ) : null}
                  </div>
                ) : (
                  <form onSubmit={onSubmit} className="space-y-4">
                    <div>
                      <h2 className="text-lg font-extrabold text-[#1C2928]">
                        {isVehicle ? 'Gửi yêu cầu thuê xe' : 'Gửi yêu cầu đặt bàn'}
                      </h2>
                      <p className="mt-1 text-xs leading-relaxed text-[#5B6E69]">
                        {servicePaymentNotice(detail)}
                      </p>
                      <p className="mt-2 inline-flex items-center gap-1.5 rounded-full border border-[#C2D6CC] bg-[#E8F0EA] px-3 py-1 text-[11px] font-bold text-[#174B4A]">
                        <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                          {isPrepaid ? 'credit_card' : 'storefront'}
                        </span>
                        {isPrepaid ? 'Thanh toán trước toàn bộ qua payOS' : 'Thanh toán tại chỗ'}
                      </p>
                      {isPrepaid ? (
                        <p className="mt-2 text-[11px] leading-relaxed text-[#5B6E69]">{SERVICE_REFUND_POLICY_NOTICE}</p>
                      ) : null}
                    </div>

                    {sessionStatus === 'unauthenticated' ? (
                      <div className="rounded-xl border border-[#C2D6CC] bg-[#E8F0EA] p-4 text-sm text-[#174B4A]">
                        <p className="font-bold">Đăng nhập tài khoản Du khách để gửi yêu cầu</p>
                        <Link href={signInHref} className={`${BTN_PRIMARY} mt-3 w-full`}>
                          Đăng nhập ngay
                        </Link>
                      </div>
                    ) : context && context.role !== 'Traveler' ? (
                      (() => {
                        const workspaceAction = getWorkspaceActionMeta(context);
                        return (
                          <div className="space-y-3 rounded-xl border border-[#FDE68A] bg-[#FEF3E2] p-4 text-xs font-semibold text-[#92400E]">
                            <p>
                              Tài khoản hiện tại ({getRoleDisplayLabel(context.role)}) không thuộc vai trò Du khách nên không thể gửi yêu cầu đặt dịch vụ.
                            </p>
                            {workspaceAction && (
                              <Link href={workspaceAction.href} className={`${BTN_PRIMARY} w-full text-xs`}>
                                {workspaceAction.label}
                              </Link>
                            )}
                          </div>
                        );
                      })()
                    ) : (
                      <>
                        {/* Step 1: Date & Slot picker */}
                        <div>
                          <label className="block text-xs font-bold uppercase tracking-wide text-[#5B6E69]">
                            {isVehicle ? '1. Chọn ngày & giờ nhận xe' : '1. Chọn ngày & khung giờ đến ăn'}
                          </label>
                          {slotsLoading ? (
                            <p className="mt-2 text-xs text-[#5B6E69]">Đang tải lịch trống...</p>
                          ) : groupedDates.length === 0 ? (
                            <div className="mt-2 rounded-xl border border-[#DCE2DD] bg-[#F7F8F6] p-3 text-xs font-semibold text-[#5B6E69]">
                              Nhà cung cấp chưa mở khung giờ trống trong 30 ngày tới.
                            </div>
                          ) : (
                            <div className="mt-2 space-y-2.5">
                              <div className="flex flex-wrap gap-1.5">
                                {groupedDates.slice(0, 14).map(([dateKey]) => (
                                  <button
                                    key={dateKey}
                                    type="button"
                                    onClick={() => {
                                      setSelectedDateKey(dateKey);
                                      setSelectedSlot(null);
                                    }}
                                    className={
                                      selectedDateKey === dateKey
                                        ? 'rounded-lg bg-[#174B4A] px-2.5 py-1.5 text-xs font-bold text-white'
                                        : 'rounded-lg border border-[#DCE2DD] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#1C2928] hover:border-[#174B4A]'
                                    }
                                  >
                                    {dateKey.split('-').reverse().join('/')}
                                  </button>
                                ))}
                              </div>

                              <div className="flex flex-wrap gap-2">
                                {slotsForSelectedDate.map((slot) => {
                                  const isPicked = selectedSlot?.startsAt === slot.startsAt;
                                  return (
                                    <button
                                      key={slot.startsAt}
                                      type="button"
                                      onClick={() => selectSlot(slot)}
                                      className={
                                        isPicked
                                          ? 'rounded-xl border border-[#174B4A] bg-[#E8F0EA] px-3 py-2 text-xs font-extrabold text-[#174B4A]'
                                          : 'rounded-xl border border-[#DCE2DD] bg-white px-3 py-2 text-xs font-semibold text-[#1C2928] hover:border-[#174B4A]'
                                      }
                                    >
                                      <span>{formatVietnamTimeOnly(slot.startsAt)}</span>
                                      <span className="ml-1.5 text-[11px] font-medium text-[#5B6E69]">
                                        (còn {slot.remainingQuantity})
                                      </span>
                                    </button>
                                  );
                                })}
                              </div>
                            </div>
                          )}
                        </div>

                        {/* Vehicle-only return date/time */}
                        {isVehicle && selectedSlot ? (
                          <div>
                            <label htmlFor="return-time" className="block text-xs font-bold uppercase tracking-wide text-[#5B6E69]">
                              2. Ngày & giờ trả xe (giờ Việt Nam)
                            </label>
                            <input
                              id="return-time"
                              type="datetime-local"
                              required
                              value={returnLocal}
                              onChange={(e) => setReturnLocal(e.target.value)}
                              className={INPUT_CLASS}
                            />
                            <p className="mt-1 text-[11px] text-[#5B6E69]">
                              Nhận xe: {formatVietnamDateTime(selectedSlot.startsAt)} · Tính phí dự kiến:{' '}
                              <strong>{billingDays} ngày</strong>
                            </p>
                          </div>
                        ) : null}

                        {/* Quantity stepper */}
                        {selectedSlot ? (
                          <div className="flex items-center justify-between rounded-xl border border-[#DCE2DD] bg-[#FBF9F4] px-4 py-3">
                            <div>
                              <p className="text-xs font-bold text-[#1C2928]">
                                {isVehicle ? 'Số lượng xe' : 'Số lượng khách'}
                              </p>
                              <p className="text-[11px] text-[#5B6E69]">
                                Tối đa {selectedSlot.remainingQuantity} {isVehicle ? 'xe' : 'khách/chỗ'} còn trống
                              </p>
                            </div>
                            <div className="flex items-center gap-3">
                              <button
                                type="button"
                                aria-label="Giảm số lượng"
                                disabled={quantity <= 1}
                                onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                                className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#BFC9C3] bg-white font-bold text-[#1C2928] disabled:opacity-40"
                              >
                                −
                              </button>
                              <span className="w-6 text-center text-sm font-extrabold text-[#1C2928]">
                                {quantity}
                              </span>
                              <button
                                type="button"
                                aria-label="Tăng số lượng"
                                disabled={quantity >= selectedSlot.remainingQuantity}
                                onClick={() =>
                                  setQuantity((q) => Math.min(selectedSlot.remainingQuantity, q + 1))
                                }
                                className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#BFC9C3] bg-white font-bold text-[#1C2928] disabled:opacity-40"
                              >
                                +
                              </button>
                            </div>
                          </div>
                        ) : null}

                        {/* Contact fields */}
                        <div className="space-y-3 border-t border-[#EFF2F0] pt-3">
                          <p className="text-xs font-bold uppercase tracking-wide text-[#5B6E69]">
                            Thông tin liên hệ
                          </p>
                          <div>
                            <label htmlFor="contact-name" className="text-xs font-semibold text-[#1C2928]">
                              Họ và tên *
                            </label>
                            <input
                              id="contact-name"
                              required
                              maxLength={150}
                              value={contactName}
                              onChange={(e) => setContactName(e.target.value)}
                              placeholder="Nguyễn Văn A"
                              className={INPUT_CLASS}
                            />
                          </div>
                          <div className="grid gap-3 sm:grid-cols-2">
                            <div>
                              <label htmlFor="contact-phone" className="text-xs font-semibold text-[#1C2928]">
                                Số điện thoại *
                              </label>
                              <input
                                id="contact-phone"
                                type="tel"
                                required
                                maxLength={20}
                                value={contactPhone}
                                onChange={(e) => setContactPhone(e.target.value)}
                                placeholder="0905123456"
                                className={INPUT_CLASS}
                              />
                            </div>
                            <div>
                              <label htmlFor="contact-email" className="text-xs font-semibold text-[#1C2928]">
                                Email *
                              </label>
                              <input
                                id="contact-email"
                                type="email"
                                required
                                maxLength={256}
                                value={contactEmail}
                                onChange={(e) => setContactEmail(e.target.value)}
                                placeholder="traveler@example.com"
                                className={INPUT_CLASS}
                              />
                            </div>
                          </div>
                          <div>
                            <label htmlFor="special-request" className="text-xs font-semibold text-[#1C2928]">
                              {isVehicle
                                ? 'Yêu cầu bổ sung (mũ bảo hiểm, giao xe tận nơi...)'
                                : 'Ghi chú ăn uống (dị ứng, ăn chay, phòng riêng...)'}
                            </label>
                            {isRestaurant ? (
                              <div className="mt-1.5 flex flex-wrap gap-1.5">
                                {RESTAURANT_QUICK_NOTES.map((tag) => (
                                  <button
                                    key={tag}
                                    type="button"
                                    onClick={() => appendQuickNote(tag)}
                                    className="rounded-full border border-[#C2D6CC] bg-[#E8F0EA] px-2.5 py-1 text-[11px] font-semibold text-[#174B4A] hover:bg-[#DAE8DF]"
                                  >
                                    + {tag}
                                  </button>
                                ))}
                              </div>
                            ) : null}
                            <textarea
                              id="special-request"
                              rows={2}
                              maxLength={1000}
                              value={specialRequest}
                              onChange={(e) => setSpecialRequest(e.target.value)}
                              className={INPUT_CLASS}
                            />
                          </div>
                        </div>

                        {/* Estimated price summary */}
                        {selectedSlot ? (
                          <div className="rounded-xl border border-[#C2D6CC] bg-[#E8F0EA]/70 p-4 text-sm">
                            <div className="flex items-center justify-between">
                              <span className="font-semibold text-[#3B4E4A]">
                                {isPrepaid
                                  ? 'Số tiền thanh toán trực tuyến'
                                  : isVehicle
                                    ? 'Tổng giá thuê dự kiến'
                                    : 'Ngân sách ăn uống dự kiến'}
                              </span>
                              <span className="text-lg font-extrabold text-[#174B4A]">
                                {formatVnd(estimatedTotal)}
                              </span>
                            </div>
                            {isVehicle && detail.refundableDepositAmount ? (
                              <div className="mt-1 flex items-center justify-between text-xs text-[#995436]">
                                <span>Tiền cọc hoàn lại (trả khi nhận xe)</span>
                                <span className="font-bold">
                                  {formatVnd(detail.refundableDepositAmount * quantity)}
                                </span>
                              </div>
                            ) : null}
                          </div>
                        ) : null}

                        {submitError ? (
                          <div className="rounded-xl border border-[#FECDD3] bg-[#FDECEF] px-3.5 py-2.5 text-xs font-semibold text-[#991B1B]">
                            {submitError}
                          </div>
                        ) : null}

                        <button
                          type="submit"
                          disabled={!selectedSlot || submitting}
                          className={`${BTN_PRIMARY} w-full`}
                        >
                          {submitting
                            ? 'Đang gửi yêu cầu...'
                            : isVehicle
                              ? 'Gửi yêu cầu thuê xe'
                              : 'Gửi yêu cầu đặt bàn'}
                        </button>
                      </>
                    )}
                  </form>
                )}
              </div>
            </aside>
          </div>
        )}
      </main>
    </div>
  );
}
