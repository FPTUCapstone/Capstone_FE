'use client';

import { ReturnTerms, readPolicy } from './ReturnTerms';

import Link from 'next/link';
import { serviceHref, type CatalogNavigation } from './catalogNavigation';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { ServiceCancellationTerms } from './ServiceCancellationTerms';
import { cancellationRuleFor, isRequestableStart, responseDeadlineFor } from './serviceTerms';

import { useWebSession } from '@/features/auth/session/useWebSession';
import {
  getRoleDisplayLabel,
  getWorkspaceActionMeta,
} from '@/features/auth/routing/roleNavigation';
import { ROUTES } from '@/lib/routes';

import {
  availabilityClosedReason,
  calculateVehicleBillingDays,
  CommercialServiceApiError,
  formatVietnamDateKey,
  formatVietnamDateTime,
  formatVietnamTimeOnly,
  formatVnd,
  getCommercialServiceAvailability,
  getCommercialServiceDetail,
  isValidContactEmail,
  isValidContactPhone,
  PRICE_UNIT_LABELS,
  SERVICE_REFUND_POLICY_NOTICE,
  servicePaymentNotice,
  submitCommercialBookingRequest,
  type AvailabilityClosedReason,
  type CommercialServiceDetail,
  type CommercialServiceSlot,
  type CommercialServiceSubmission,
} from './commercialServiceApi';
import { TRAVEL_SERVICE_CONTAINER } from './TravelServiceCatalogUi';
import { TravelServiceCoverImage } from './TravelServiceCoverImage';
import { myRequestsHref } from './myRequestsHref';
import { serviceAttributeRows } from './serviceAttributes';
import { TravelServicesTabs, type TravelServiceTab } from './TravelServicesTabs';
import { withoutPostcode } from '@/lib/address';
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

// The table is held for the chosen time (the backend defaults to 2 hours when none is sent).
const RESTAURANT_DURATIONS: { label: string; minutes: number }[] = [
  { label: '1 giờ 30', minutes: 90 },
  { label: '2 giờ', minutes: 120 },
  { label: '3 giờ', minutes: 180 },
];

const VEHICLE_QUICK_NOTES = [
  'Thêm mũ bảo hiểm',
  'Cần áo mưa',
  'Cần giá đỡ điện thoại',
];

const VEHICLE_DURATION_PRESETS: { label: string; hours: number }[] = [
  { label: '4 giờ', hours: 4 },
  { label: '12 giờ', hours: 12 },
  { label: '1 ngày', hours: 24 },
  { label: '2 ngày', hours: 48 },
  { label: '3 ngày', hours: 72 },
  { label: '1 tuần', hours: 168 },
];

const MAX_RENTAL_HOURS = 30 * 24;

function formatRentalDuration(ms: number): string {
  const totalHours = Math.round(ms / 3_600_000);
  const days = Math.floor(totalHours / 24);
  const hours = totalHours % 24;
  return [days ? `${days} ngày` : '', hours ? `${hours} giờ` : ''].filter(Boolean).join(' ') || 'Dưới 1 giờ';
}

/** Weekday / day / month parts for a Vietnam-local `YYYY-MM-DD` key. */
function dateChipParts(dateKey: string, todayKey: string, tomorrowKey: string) {
  const [, month, day] = dateKey.split('-');
  const weekday =
    dateKey === todayKey
      ? 'Hôm nay'
      : dateKey === tomorrowKey
        ? 'Ngày mai'
        : new Intl.DateTimeFormat('vi-VN', { weekday: 'short', timeZone: 'Asia/Ho_Chi_Minh' }).format(
            new Date(`${dateKey}T12:00:00+07:00`)
          );
  return { weekday, day, month: `Th ${Number(month)}` };
}

function StepHeading({ step, title, hint }: { step: number; title: string; hint?: string }) {
  return (
    <div className="flex items-start gap-2.5">
      <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#174B4A] text-[11px] font-extrabold text-white">
        {step}
      </span>
      <div>
        <p className="text-sm font-extrabold text-[#1C2928]">{title}</p>
        {hint ? <p className="text-[11px] text-[#5B6E69]">{hint}</p> : null}
      </div>
    </div>
  );
}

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

export function CommercialServiceDetailBooking({ serviceId, itineraryId, ...filters }: CatalogNavigation & { serviceId: number }) {
  const session = useWebSession();
  return <CommercialServiceDetailBookingContent
    key={JSON.stringify([serviceId, itineraryId, session.context?.role, session.context?.userId ?? session.context?.email])}
    serviceId={serviceId}
    itineraryId={itineraryId}
    {...filters}
    session={session}
  />;
}

function CommercialServiceDetailBookingContent({ serviceId, itineraryId, session, ...filters }: CatalogNavigation & {
  serviceId: number;
  session: ReturnType<typeof useWebSession>;
}) {
  const { status: sessionStatus, context } = session;
  const [detail, setDetail] = useState<CommercialServiceDetail | null>(null);
  const [slots, setSlots] = useState<CommercialServiceSlot[]>([]);
  const [loading, setLoading] = useState(true);
  const [slotsLoading, setSlotsLoading] = useState(false);
  const [error, setError] = useState('');
  const [closedReason, setClosedReason] = useState<AvailabilityClosedReason | null>(null);

  const [selectedDateKey, setSelectedDateKey] = useState('');
  const [selectedSlot, setSelectedSlot] = useState<CommercialServiceSlot | null>(null);
  // TM-253 (D4): the deadline a request for the picked time would get, worked out when the time is picked.
  const [responseDeadline, setResponseDeadline] = useState<string | null>(null);
  const [returnLocal, setReturnLocal] = useState('');
  const [diningMinutes, setDiningMinutes] = useState(120);
  const [quantity, setQuantity] = useState(1);
  const [contactName, setContactName] = useState(() => (context?.role === 'Traveler' ? context.fullName : '') ?? '');
  const [contactPhone, setContactPhone] = useState('');
  const [contactEmail, setContactEmail] = useState(() => (context?.role === 'Traveler' ? context.email : '') ?? '');
  const [specialRequest, setSpecialRequest] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [receipt, setReceipt] = useState<CommercialServiceSubmission | null>(null);

  const loadAvailability = async (id: number, signal?: AbortSignal) => {
    setSlotsLoading(true);
    try {
      const list = await getCommercialServiceAvailability(id, signal);
      // TM-253 (D4): a request must start at least an hour from now, so earlier slots are not offered.
      const openSlots = list.filter((s) => s.remainingQuantity > 0 && isRequestableStart(s.startsAt));
      setSlots(openSlots);
      const firstDate = openSlots[0] ? formatVietnamDateKey(openSlots[0].startsAt) : '';
      setSelectedDateKey((curr) =>
        curr && openSlots.some((s) => formatVietnamDateKey(s.startsAt) === curr) ? curr : firstDate
      );
      setSelectedSlot(null);
      setResponseDeadline(null);
    } catch (err) {
      const reason = availabilityClosedReason(err);
      if (reason) setClosedReason(reason);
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
  const isDeposit = detail?.paymentPolicy === 'Deposit';
  const isPrepaid = detail?.paymentPolicy === 'Full' || isDeposit;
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

  const [[todayKey, tomorrowKey]] = useState(() => {
    const now = Date.now();
    return [
      formatVietnamDateKey(new Date(now).toISOString()),
      formatVietnamDateKey(new Date(now + 86_400_000).toISOString()),
    ] as const;
  });
  const rentalDurationMs =
    isVehicle && selectedSlot && returnIso ? Date.parse(returnIso) - Date.parse(selectedSlot.startsAt) : null;
  const rentalDurationInvalid =
    rentalDurationMs != null && (rentalDurationMs < 3_600_000 || rentalDurationMs > MAX_RENTAL_HOURS * 3_600_000);
  const prefilledFromSession = Boolean(context?.role === 'Traveler' && (context.fullName || context.email));

  function selectSlot(slot: CommercialServiceSlot) {
    setSelectedSlot(slot);
    setResponseDeadline(responseDeadlineFor(slot.startsAt).toISOString());
    setQuantity((q) => Math.min(Math.max(1, q), slot.remainingQuantity));
    setSubmitError('');
    if (isVehicle) {
      setReturnLocal(addHoursToLocalInput(slot.startsAt, 12));
    }
  }

  function toggleQuickNote(tag: string) {
    setSpecialRequest((prev) => {
      const parts = prev
        .split(';')
        .map((part) => part.trim())
        .filter(Boolean);
      const exists = parts.includes(tag);
      const next = exists ? parts.filter((part) => part !== tag) : [...parts, tag];
      return next.join('; ').slice(0, 1000);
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
          expectedPriceAmount: detail.priceAmount,
          expectedPriceUnit: detail.priceUnit,
          ...(isVehicle ? { expectedTerms: [detail.refundableDepositAmount ?? 0, detail.attributes?.lateFeePerHour ?? 0,
            detail.attributes?.lateGraceMinutes ?? 0, detail.attributes?.lateFeeCap ?? 0].join('-') } : {}),
          startsAt: selectedSlot.startsAt,
          endsAt: isVehicle
            ? returnIso
            : isRestaurant
            ? new Date(Date.parse(selectedSlot.startsAt) + diningMinutes * 60_000).toISOString()
            : null,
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
      if (apiErr?.errorCode === 'ServiceBooking.PriceChanged') {
        // TM-253 (D3): show the new price before the traveler sends again.
        setDetail(await getCommercialServiceDetail(detail.id).catch(() => detail));
      }
      if (apiErr && (apiErr.status === 409 || apiErr.errorCode === 'MSG70' || apiErr.errorCode === 'MSG71'
        || apiErr.errorCode === 'MSG75' || apiErr.errorCode === 'ServiceBooking.TooSoon')) {
        if (apiErr.errorCode === 'MSG75') setClosedReason('closed');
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
            href={serviceHref({ itineraryId, ...filters }, activeTab)}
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
                <div className="h-64 w-full bg-gradient-to-br from-[#E8F0EA] via-[#F2EFE6] to-[#F7F5EF]">
                  <TravelServiceCoverImage
                    imageUrl={detail.coverImageUrl}
                    alt={detail.name}
                    fallbackIcon={isVehicle ? 'two_wheeler' : 'restaurant'}
                    iconClassName="text-[48px]"
                    emptyContainerClassName="flex h-full w-full items-center justify-center text-[#174B4A]"
                  />
                </div>

                <div className="p-6">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-full border border-[#C2D6CC] bg-[#E8F0EA] px-3 py-1 text-xs font-bold text-[#174B4A]">
                      {isVehicle ? 'Thuê xe' : 'Đặt bàn nhà hàng'}
                    </span>
                    <span className="text-xs font-bold text-[#5B6E69]">{detail.providerName}</span>
                  </div>

                  <h1 className="mt-2 text-2xl font-extrabold text-[#1C2928]">{detail.name}</h1>

                  {detail.fulfilmentLocationLabel ? (() => {
                    const cleanPlace = withoutPostcode(detail.fulfilmentLocationLabel);
                    const mapsHref = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(cleanPlace)}`;
                    return (
                      <p className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-[#5B6E69]">
                        <span className="inline-flex items-center gap-1.5">
                          <span className="material-symbols-outlined text-[18px] text-[#174B4A]" aria-hidden="true">
                            location_on
                          </span>
                          <span>{cleanPlace}</span>
                        </span>
                        <a
                          href={mapsHref}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-xs font-bold text-[#174B4A] underline underline-offset-2 hover:text-[#103B39]"
                        >
                          Mở Google Maps
                        </a>
                      </p>
                    );
                  })() : null}

                  <div className="mt-4 flex flex-wrap items-center gap-2 border-y border-[#EFF2F0] py-4">
                    <div className="flex flex-wrap items-baseline gap-1.5">
                      <span className="text-2xl font-extrabold text-[#174B4A]">
                        {formatVnd(detail.priceAmount)}
                      </span>
                      <span className="text-sm font-semibold text-[#5B6E69]">
                        {PRICE_UNIT_LABELS[detail.priceUnit] ?? ''}
                      </span>
                    </div>
                    <span className="rounded-full border border-[#C2D6CC] bg-[#E8F0EA] px-2.5 py-0.5 text-[11px] font-bold text-[#174B4A]">
                      {isDeposit ? 'Thanh toán trước một phần qua payOS' : isPrepaid ? 'Thanh toán trước toàn bộ qua payOS' : 'Thanh toán tại chỗ'}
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
                      <dl className="mt-2 grid grid-cols-1 gap-3 rounded-xl border border-[#EFF2F0] bg-[#FBF9F4] p-4 text-sm sm:grid-cols-2">
                        {serviceAttributeRows(detail.attributes).map((row) => (
                          <div key={row.key} className="min-w-0">
                            <dt className="text-xs font-semibold text-[#5B6E69]">{row.label}</dt>
                            <dd className="break-words font-bold text-[#1C2928]">{row.value}</dd>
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
                {isVehicle && <ReturnTerms terms={{ securityPerUnit: 0, policy: readPolicy(detail.attributes) }} quantity={quantity} vehicle/>}
                {isVehicle && detail.refundableDepositAmount != null ? (
                  <div className="rounded-xl border border-[#EECAB7] bg-[#FDF2EC] p-3.5 text-sm text-[#995436]">
                    <p className="font-bold">
                      Tiền cọc hoàn lại khi trả xe: {formatVnd(detail.refundableDepositAmount)} / xe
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
                <ServiceCancellationTerms
                  rule={cancellationRuleFor(detail.paymentPolicy)}
                  providerNote={detail.cancellationPolicySummary}
                />
                {isPrepaid ? (
                  <p className="text-xs leading-relaxed text-[#5B6E69]">{SERVICE_REFUND_POLICY_NOTICE}</p>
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
              <div className={`${SURFACE_CARD} p-5 sm:p-6 lg:sticky lg:top-20`}>
                {receipt ? (
                  <div className="space-y-4">
                    <div className="text-center">
                      <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[#E6F7F0] text-[#065F46]">
                        <span className="material-symbols-outlined text-[26px]" aria-hidden="true">
                          check_circle
                        </span>
                      </div>
                      <h2 className="mt-2.5 text-lg font-extrabold text-[#1C2928]">
                        Đã gửi yêu cầu {receipt.requestCode}
                      </h2>
                      <span className="mt-2 inline-flex rounded-full border border-[#FDE68A] bg-[#FEF3E2] px-3 py-1 text-xs font-bold text-[#92400E]">
                        {responseDeadline
                          ? `Đối tác trả lời trước ${formatVietnamDateTime(responseDeadline)}`
                          : 'Chờ đối tác trả lời'}
                      </span>
                    </div>

                    <div className="space-y-2 rounded-xl border border-[#C2D6CC] bg-[#E8F0EA]/70 p-4 text-xs">
                      <div className="flex justify-between gap-2">
                        <span className="font-semibold text-[#5B6E69]">Dịch vụ</span>
                        <span className="text-right font-bold text-[#1C2928]">{detail.name}</span>
                      </div>
                      {selectedSlot ? (
                        <div className="flex justify-between gap-2">
                          <span className="font-semibold text-[#5B6E69]">Thời gian</span>
                          <span className="text-right font-bold text-[#1C2928]">
                            {formatVietnamDateTime(selectedSlot.startsAt)}
                            {isVehicle && returnIso ? ` → ${formatVietnamDateTime(returnIso)}` : ''}
                          </span>
                        </div>
                      ) : null}
                      <div className="flex justify-between gap-2">
                        <span className="font-semibold text-[#5B6E69]">{isVehicle ? 'Số lượng xe' : 'Số khách'}</span>
                        <span className="font-bold text-[#1C2928]">{quantity}</span>
                      </div>
                      {detail.fulfilmentLocationLabel ? (
                        <div className="flex justify-between gap-2">
                          <span className="font-semibold text-[#5B6E69]">Địa điểm</span>
                          <span className="text-right font-medium text-[#1C2928]">
                            {withoutPostcode(detail.fulfilmentLocationLabel)}
                          </span>
                        </div>
                      ) : null}
                      <div className="flex items-baseline justify-between gap-2 border-t border-[#C2D6CC] pt-2">
                        <span className="font-semibold text-[#3B4E4A]">
                          {isDeposit ? 'Tổng giá dự kiến' : isPrepaid ? 'Cần thanh toán sau khi xác nhận' : isVehicle ? 'Giá thuê dự kiến' : 'Ngân sách ăn uống dự kiến'}
                        </span>
                        <span className="text-base font-extrabold text-[#174B4A]">
                          {formatVnd(receipt.estimatedAmount)}
                        </span>
                      </div>
                    </div>

                    <p className="text-center text-xs leading-relaxed text-[#5B6E69]">{servicePaymentNotice(detail)}</p>
                    <div className="flex flex-col gap-2 pt-1">
                      <Link
                        href={myRequestsHref(activeTab, itineraryId)}
                        className={BTN_PRIMARY}
                      >
                        Theo dõi yêu cầu của tôi
                      </Link>
                      {itineraryId ? (
                        <Link
                          href={`/itinerary/${itineraryId}`}
                          className="rounded-xl border border-[#BFC9C3] bg-white px-4 py-2.5 text-center text-sm font-bold text-[#1C2928] hover:border-[#174B4A]"
                        >
                          Quay lại lịch trình #{itineraryId}
                        </Link>
                      ) : null}
                      <button
                        type="button"
                        onClick={() => {
                          setReceipt(null);
                          setSubmitError('');
                          void loadAvailability(detail.id);
                        }}
                        className="rounded-xl border border-[#DCE2DD] bg-white px-4 py-2 text-xs font-bold text-[#5B6E69] transition hover:border-[#174B4A] hover:text-[#174B4A]"
                      >
                        Gửi thêm yêu cầu khác
                      </button>
                    </div>
                  </div>
                ) : closedReason ? (
                  <div className="space-y-3 text-center">
                    <span className="material-symbols-outlined text-[36px] text-[#995436]" aria-hidden="true">
                      event_busy
                    </span>
                    <h2 className="text-base font-extrabold text-[#1C2928]">
                      {closedReason === 'closed' ? 'Dịch vụ tạm ngừng nhận yêu cầu' : 'Chưa thể đặt dịch vụ này trực tuyến'}
                    </h2>
                    <p className="text-sm text-[#5B6E69]">
                      {closedReason === 'closed'
                        ? 'Nhà cung cấp vừa đóng lịch nhận đặt mới. Bạn vẫn có thể xem thông tin hoặc chọn dịch vụ khác.'
                        : 'Hiện TripMate chưa nhận yêu cầu đặt cho dịch vụ này. Bạn vẫn có thể xem thông tin, liên hệ nhà cung cấp hoặc chọn dịch vụ khác.'}
                    </p>
                    {closedReason === 'notBookable' && detail.providerContactPhone ? (
                      <a
                        href={`tel:${detail.providerContactPhone}`}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-[#BFC9C3] bg-white px-4 py-2 text-sm font-bold text-[#174B4A] hover:border-[#174B4A]"
                      >
                        <span className="material-symbols-outlined text-[18px]" aria-hidden="true">call</span>
                        {detail.providerContactPhone}
                      </a>
                    ) : null}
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
                    <div className="border-b border-[#EFF2F0] pb-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h2 className="text-lg font-extrabold text-[#1C2928]">
                          {isVehicle ? 'Gửi yêu cầu thuê xe' : 'Gửi yêu cầu đặt bàn'}
                        </h2>
                        {itineraryId ? (
                          <span className="rounded-full border border-[#C2D6CC] bg-[#E8F0EA] px-2.5 py-0.5 text-[11px] font-bold text-[#174B4A]">
                            Lịch trình #{itineraryId}
                          </span>
                        ) : null}
                      </div>
                      <p className="mt-1 text-xs leading-relaxed text-[#5B6E69]">
                        {servicePaymentNotice(detail)}
                      </p>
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
                        {/* Step 1: Pickup date & time */}
                        <div className="space-y-3">
                          <StepHeading
                            step={1}
                            title={isVehicle ? 'Chọn ngày & giờ nhận xe' : 'Chọn ngày & khung giờ đến'}
                            hint="Chỉ hiển thị khung giờ nhà cung cấp còn trống (giờ Việt Nam)."
                          />
                          {slotsLoading ? (
                            <div className="flex gap-2">
                              {[0, 1, 2, 3].map((i) => (
                                <div key={i} className="h-[72px] w-[68px] animate-pulse rounded-xl bg-[#EFF2F0]" />
                              ))}
                            </div>
                          ) : groupedDates.length === 0 ? (
                            <div className="rounded-xl border border-dashed border-[#DCE2DD] bg-[#F7F8F6] p-4 text-center text-xs font-semibold text-[#5B6E69]">
                              Nhà cung cấp chưa mở khung giờ trống trong 30 ngày tới.
                            </div>
                          ) : (
                            <>
                              <div
                                role="radiogroup"
                                aria-label={isVehicle ? 'Ngày nhận xe' : 'Ngày đến'}
                                className="-mx-1 flex snap-x gap-2 overflow-x-auto px-1 pb-1"
                              >
                                {groupedDates.slice(0, 14).map(([dateKey, dateSlots]) => {
                                  const parts = dateChipParts(dateKey, todayKey, tomorrowKey);
                                  const isActive = selectedDateKey === dateKey;
                                  return (
                                    <button
                                      key={dateKey}
                                      type="button"
                                      role="radio"
                                      aria-checked={isActive}
                                      aria-label={`${parts.weekday} ${dateKey.split('-').reverse().join('/')}`}
                                      onClick={() => {
                                        setSelectedDateKey(dateKey);
                                        setSelectedSlot(null);
                                      }}
                                      className={`flex w-[68px] shrink-0 snap-start flex-col items-center rounded-xl border px-1 py-2 transition ${
                                        isActive
                                          ? 'border-[#174B4A] bg-[#174B4A] text-white shadow-2xs'
                                          : 'border-[#DCE2DD] bg-white text-[#1C2928] hover:border-[#174B4A]'
                                      }`}
                                    >
                                      <span className={`text-[10px] font-bold ${isActive ? 'text-white/80' : 'text-[#5B6E69]'}`}>
                                        {parts.weekday}
                                      </span>
                                      <span className="text-lg font-extrabold leading-tight">{parts.day}</span>
                                      <span className={`text-[10px] font-semibold ${isActive ? 'text-white/80' : 'text-[#5B6E69]'}`}>
                                        {parts.month} · {dateSlots.length} giờ
                                      </span>
                                    </button>
                                  );
                                })}
                              </div>

                              <div role="radiogroup" aria-label={isVehicle ? 'Giờ nhận xe' : 'Khung giờ đến'} className="grid grid-cols-3 gap-2">
                                {slotsForSelectedDate.map((slot) => {
                                  const isPicked = selectedSlot?.startsAt === slot.startsAt;
                                  return (
                                    <button
                                      key={slot.startsAt}
                                      type="button"
                                      role="radio"
                                      aria-checked={isPicked}
                                      onClick={() => selectSlot(slot)}
                                      className={`relative flex flex-col items-center rounded-xl border px-2 py-2 transition ${
                                        isPicked
                                          ? 'border-[#174B4A] bg-[#E8F0EA] text-[#174B4A] ring-2 ring-[#174B4A]/15'
                                          : 'border-[#DCE2DD] bg-white text-[#1C2928] hover:border-[#174B4A]'
                                      }`}
                                    >
                                      {isPicked ? (
                                        <span className="material-symbols-outlined absolute right-1.5 top-1.5 text-[14px]" aria-hidden="true">
                                          check_circle
                                        </span>
                                      ) : null}
                                      <span className="text-sm font-extrabold">{formatVietnamTimeOnly(slot.startsAt)}</span>
                                      <span className={`text-[10px] font-semibold ${slot.remainingQuantity <= 2 ? 'text-[#995436]' : 'text-[#5B6E69]'}`}>
                                        Còn {slot.remainingQuantity} {isVehicle ? 'xe' : 'chỗ'}
                                      </span>
                                    </button>
                                  );
                                })}
                              </div>
                            </>
                          )}
                        </div>

                        {/* Step 2: Duration / return time & Quantity */}
                        {selectedSlot ? (
                          <div className="space-y-3 border-t border-[#EFF2F0] pt-4">
                            <StepHeading
                              step={2}
                              title={isVehicle ? 'Thời lượng & số lượng xe' : 'Thời gian dùng bữa & số khách'}
                              hint={
                                isVehicle
                                  ? `Thuê từ 1 giờ đến 30 ngày · Tối đa ${selectedSlot.remainingQuantity} xe.`
                                  : `Còn tối đa ${selectedSlot.remainingQuantity} khách/chỗ · Giữ bàn thêm 15 phút.`
                              }
                            />

                            {isVehicle ? (
                              <>
                                <div className="flex flex-wrap gap-1.5">
                                  {VEHICLE_DURATION_PRESETS.map((preset) => {
                                    const isActive = rentalDurationMs === preset.hours * 3_600_000;
                                    return (
                                      <button
                                        key={preset.hours}
                                        type="button"
                                        aria-pressed={isActive}
                                        onClick={() => setReturnLocal(addHoursToLocalInput(selectedSlot.startsAt, preset.hours))}
                                        className={`cursor-pointer rounded-full border px-3 py-1 text-xs font-bold transition ${
                                          isActive
                                            ? 'border-[#174B4A] bg-[#174B4A] text-white'
                                            : 'border-[#DCE2DD] bg-white text-[#1C2928] hover:border-[#174B4A] hover:text-[#174B4A]'
                                        }`}
                                      >
                                        {preset.label}
                                      </button>
                                    );
                                  })}
                                </div>

                                <div className="grid gap-2.5 rounded-xl border border-[#DCE2DD] bg-[#FBF9F4] p-3 sm:grid-cols-2">
                                  <div>
                                    <span className="text-[11px] font-semibold text-[#5B6E69]">Nhận xe</span>
                                    <p className="mt-1 text-xs font-extrabold text-[#1C2928]">
                                      {formatVietnamDateTime(selectedSlot.startsAt)}
                                    </p>
                                  </div>
                                  <div>
                                    <label htmlFor="return-time" className="text-[11px] font-semibold text-[#1C2928]">
                                      Trả xe (chọn nhanh hoặc chỉnh giờ)
                                    </label>
                                    <input
                                      id="return-time"
                                      type="datetime-local"
                                      required
                                      value={returnLocal}
                                      min={addHoursToLocalInput(selectedSlot.startsAt, 1)}
                                      max={addHoursToLocalInput(selectedSlot.startsAt, MAX_RENTAL_HOURS)}
                                      onChange={(e) => setReturnLocal(e.target.value)}
                                      aria-invalid={rentalDurationInvalid || undefined}
                                      className="mt-1 block w-full rounded-lg border border-[#BFC9C3] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#1C2928] focus:border-[#174B4A] focus:outline-none"
                                    />
                                  </div>
                                  <p
                                    className={`border-t border-[#EFF2F0] pt-2 text-[11px] font-semibold sm:col-span-2 ${
                                      rentalDurationInvalid ? 'text-[#991B1B]' : 'text-[#5B6E69]'
                                    }`}
                                  >
                                    {rentalDurationMs == null
                                      ? 'Chọn thời gian trả xe để xem thời lượng thuê.'
                                      : rentalDurationInvalid
                                        ? 'Thời lượng thuê phải từ 1 giờ đến tối đa 30 ngày.'
                                        : `Thời lượng: ${formatRentalDuration(rentalDurationMs)}${
                                            detail.priceUnit === 'PerDay' ? ` · Tính phí ${billingDays} ngày` : ''
                                          }`}
                                  </p>
                                </div>
                              </>
                            ) : isRestaurant ? (
                              <fieldset className="space-y-1.5">
                                <legend className="sr-only">Thời gian dùng bữa dự kiến</legend>
                                <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Thời gian dùng bữa dự kiến">
                                  {RESTAURANT_DURATIONS.map((option) => (
                                    <button
                                      key={option.minutes}
                                      type="button"
                                      role="radio"
                                      aria-checked={diningMinutes === option.minutes}
                                      onClick={() => setDiningMinutes(option.minutes)}
                                      className={`min-h-9 cursor-pointer rounded-xl border px-3 py-1.5 text-xs font-bold transition ${
                                        diningMinutes === option.minutes
                                          ? 'border-[#174B4A] bg-[#174B4A] text-white'
                                          : 'border-[#BFC9C3] bg-white text-[#1C2928] hover:bg-[#F1F5F3]'
                                      }`}
                                    >
                                      {option.label}
                                    </button>
                                  ))}
                                </div>
                              </fieldset>
                            ) : null}

                            <div className="flex items-center justify-between rounded-xl border border-[#DCE2DD] bg-[#FBF9F4] px-4 py-2">
                              <span className="text-xs font-semibold text-[#1C2928]">
                                {isVehicle ? 'Số lượng xe' : 'Số lượng khách'}
                              </span>
                              <div className="flex items-center gap-3">
                                <button
                                  type="button"
                                  aria-label="Giảm số lượng"
                                  disabled={quantity <= 1}
                                  onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                                  className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-[#BFC9C3] bg-white font-bold text-[#1C2928] disabled:opacity-40"
                                >
                                  −
                                </button>
                                <span aria-live="polite" className="w-6 text-center text-sm font-extrabold text-[#1C2928]">
                                  {quantity}
                                </span>
                                <button
                                  type="button"
                                  aria-label="Tăng số lượng"
                                  disabled={quantity >= selectedSlot.remainingQuantity}
                                  onClick={() =>
                                    setQuantity((q) => Math.min(selectedSlot.remainingQuantity, q + 1))
                                  }
                                  className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-[#BFC9C3] bg-white font-bold text-[#1C2928] disabled:opacity-40"
                                >
                                  +
                                </button>
                              </div>
                            </div>
                          </div>
                        ) : (
                          <div className="space-y-2 border-t border-[#EFF2F0] pt-4">
                            <StepHeading
                              step={2}
                              title={isVehicle ? 'Thời lượng & số lượng xe' : 'Thời gian dùng bữa & số khách'}
                              hint="Chọn ngày và khung giờ ở bước 1 để thiết lập."
                            />
                          </div>
                        )}

                        {/* Step 3: Contact fields */}
                        <div className="space-y-3 border-t border-[#EFF2F0] pt-4">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <StepHeading step={3} title="Thông tin liên hệ" hint="Nhà cung cấp dùng để xác nhận yêu cầu." />
                            {prefilledFromSession ? (
                              <span className="rounded-full bg-[#E8F0EA] px-2 py-0.5 text-[10px] font-bold text-[#174B4A]">
                                Lấy từ tài khoản
                              </span>
                            ) : null}
                          </div>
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
                                ? 'Yêu cầu bổ sung (không bắt buộc)'
                                : 'Ghi chú ưu tiên khi đặt bàn (không bắt buộc)'}
                            </label>
                            {isRestaurant || isVehicle ? (
                              <div className="mt-1.5 flex flex-wrap gap-1.5">
                                {(isVehicle ? VEHICLE_QUICK_NOTES : RESTAURANT_QUICK_NOTES).map((tag) => {
                                  const selected = specialRequest.includes(tag);
                                  return (
                                    <button
                                      key={tag}
                                      type="button"
                                      aria-pressed={selected}
                                      onClick={() => toggleQuickNote(tag)}
                                      className={`cursor-pointer rounded-full border px-2.5 py-1 text-[11px] font-semibold transition ${
                                        selected
                                          ? 'border-[#174B4A] bg-[#174B4A] text-white'
                                          : 'border-[#C2D6CC] bg-[#E8F0EA] text-[#174B4A] hover:bg-[#DAE8DF]'
                                      }`}
                                    >
                                      {selected ? '✓ ' : '+ '}
                                      {tag}
                                    </button>
                                  );
                                })}
                              </div>
                            ) : null}
                            <textarea
                              id="special-request"
                              rows={2}
                              maxLength={1000}
                              value={specialRequest}
                              onChange={(e) => setSpecialRequest(e.target.value)}
                              placeholder={
                                isVehicle
                                  ? 'Ví dụ: Thêm mũ bảo hiểm trẻ em, nhận xe đúng giờ...'
                                  : 'Ví dụ: Bàn gần cửa sổ, dị ứng hải sản (cần nhà hàng xác nhận)...'
                              }
                              className={INPUT_CLASS}
                            />
                          </div>
                        </div>

                        {/* Estimated price summary */}
                        {selectedSlot ? (
                          <div className="rounded-xl border border-[#C2D6CC] bg-[#E8F0EA]/70 p-4 text-sm">
                            {isVehicle ? (
                              <dl className="mb-2 space-y-1 border-b border-[#C2D6CC]/70 pb-2 text-xs text-[#3B4E4A]">
                                <div className="flex justify-between">
                                  <dt>Đơn giá</dt>
                                  <dd className="font-semibold">
                                    {formatVnd(detail.priceAmount)}
                                    {PRICE_UNIT_LABELS[detail.priceUnit] ?? ''}
                                  </dd>
                                </div>
                                <div className="flex justify-between">
                                  <dt>Số xe</dt>
                                  <dd className="font-semibold">× {quantity}</dd>
                                </div>
                                {detail.priceUnit === 'PerDay' ? (
                                  <div className="flex justify-between">
                                    <dt>Số ngày tính phí</dt>
                                    <dd className="font-semibold">× {billingDays}</dd>
                                  </div>
                                ) : null}
                              </dl>
                            ) : null}
                            <div className="flex items-center justify-between">
                              <span className="font-semibold text-[#3B4E4A]">
                                {isPrepaid && !isDeposit
                                  ? 'Số tiền thanh toán trực tuyến'
                                  : isVehicle
                                    ? 'Tổng giá thuê dự kiến'
                                    : 'Ngân sách ăn uống dự kiến'}
                              </span>
                              <span className="text-lg font-extrabold text-[#174B4A]">
                                {formatVnd(estimatedTotal)}
                              </span>
                            </div>
                            {isDeposit && detail.depositPercent != null && (
                              <p className="text-sm">
                                Trả trước {formatVnd(Math.floor(estimatedTotal * detail.depositPercent / 100))} qua payOS.
                                Còn trả tại chỗ {formatVnd(estimatedTotal - Math.floor(estimatedTotal * detail.depositPercent / 100))}.
                              </p>
                            )}
                            {isVehicle && detail.refundableDepositAmount ? (
                              <div className="mt-1 flex items-center justify-between text-xs text-[#995436]">
                                <span>Tiền cọc hoàn lại (trả khi nhận xe, {quantity} xe)</span>
                                <span className="font-bold">
                                  {formatVnd(detail.refundableDepositAmount * quantity)}
                                </span>
                              </div>
                            ) : null}
                          </div>
                        ) : null}

                        {responseDeadline ? (
                          <p className="text-[11px] leading-relaxed text-[#5B6E69]">
                            Đối tác trả lời trước {formatVietnamDateTime(responseDeadline)}. Quá hạn này yêu cầu tự hết hạn.
                          </p>
                        ) : null}

                        {submitError ? (
                          <div className="rounded-xl border border-[#FECDD3] bg-[#FDECEF] px-3.5 py-2.5 text-xs font-semibold text-[#991B1B]">
                            {submitError}
                          </div>
                        ) : null}

                        <button
                          type="submit"
                          disabled={!selectedSlot || submitting || rentalDurationInvalid}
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
