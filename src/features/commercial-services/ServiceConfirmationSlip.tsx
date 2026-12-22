'use client';

import { ReturnTerms } from './ReturnTerms';
import { useRef, useState } from 'react';
import { withoutPostcode } from '@/lib/address';

import { ServiceCancellationTerms } from './ServiceCancellationTerms';
import { cancellationRuleFor } from './serviceTerms';

import {
  formatVietnamDateTime,
  formatVnd,
  SERVICE_BOOKING_STATUS_LABELS,
  type TravelerServiceBookingItem,
} from './commercialServiceApi';

/** TM-253 §2.3: the slip is shown once the provider accepted the request. */
const SLIP_STATUSES = new Set(['AwaitingPayment', 'Confirmed', 'Completed']);

export function hasConfirmationSlip(item: TravelerServiceBookingItem): boolean {
  return SLIP_STATUSES.has(item.status);
}

/** Google Maps link: coordinates when the service has a POI, otherwise a search on the address or location label. */
export function serviceMapsHref(item: TravelerServiceBookingItem): string | null {
  if (item.locationLatitude != null && item.locationLongitude != null) {
    return `https://www.google.com/maps/search/?api=1&query=${item.locationLatitude},${item.locationLongitude}`;
  }
  const place = item.locationAddress || item.fulfilmentLocationLabel;
  if (!place) return null;
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(place)}`;
}

/**
 * CS-03: amounts come from the server. The page only subtracts what was paid online to show what is left to pay
 * on site; it never prices anything itself. The vehicle deposit is per vehicle and paid separately at pickup.
 */
export function slipAmounts(item: TravelerServiceBookingItem) {
  const total = item.actualAmount ?? item.estimatedAmount;
  // A duplicate payment awaiting refund is not a second payment towards this service.
  const paid = Math.max(0, (item.amountPaid ?? 0) - (item.refundAmount ?? 0));
  const dueOnline = item.amountDueOnline ?? 0;
  // The online part is what must go through payOS, whether it is paid yet or not; it is never also due on site.
  const onlinePart = Math.max(dueOnline, paid);
  const deposit = item.serviceCategory === 'Hotel' ? item.staySecurity ?? 0 : item.serviceCategory === 'Vehicle' && (item.refundableDepositAmount ?? 0) > 0
    ? (item.refundableDepositAmount ?? 0) * item.quantity
    : 0;
  return {
    total,
    paid,
    stillDueOnline: Math.max(dueOnline - paid, 0),
    dueOnSite: Math.max(total - onlinePart, 0),
    deposit,
  };
}

/** Review §1: the slip title says whether the customer can go and use the service yet. */
export function slipTitle(item: TravelerServiceBookingItem): string {
  if (item.status === 'AwaitingPayment') return 'Giữ chỗ chờ thanh toán';
  if (item.status === 'Completed') return 'Dịch vụ đã hoàn tất';
  return 'Phiếu xác nhận dịch vụ';
}

function MetaItem({ label, wide = false, children }: { label: string; wide?: boolean; children: React.ReactNode }) {
  return (
    <div className={`min-w-0 ${wide ? 'sm:col-span-2' : ''}`}>
      <dt className="text-[11px] font-bold uppercase tracking-wide text-[#5B6E69]">{label}</dt>
      <dd className="mt-0.5 break-words text-xs font-medium text-[#1C2928]">{children}</dd>
    </div>
  );
}

export function ServiceConfirmationSlip({
  item,
  useStateData: use,
  embedded = false,
}: {
  item: TravelerServiceBookingItem;
  useStateData?: import('./ServiceOps').UseState;
  /** Compact padding/border when rendered inside the tabbed request workspace. */
  embedded?: boolean;
}) {
  const slipRef = useRef<HTMLElement>(null);
  const [policyOpen, setPolicyOpen] = useState(false);
  const isVehicle = item.serviceCategory === 'Vehicle';
  const isHotel = item.serviceCategory === 'Hotel';
  const delivery = use?.stage !== 'Delivery' && use?.delivery;
  const mapsHref = delivery ? 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(delivery) : serviceMapsHref(item);
  const rawPlace = delivery || item.locationAddress || item.fulfilmentLocationLabel;
  const place = rawPlace ? withoutPostcode(rawPlace) : null;
  const { total, paid, stillDueOnline, dueOnSite, deposit } = slipAmounts(item);
  const unpaidOnline = item.status === 'AwaitingPayment' && (item.amountDueOnline ?? 0) > paid;
  const rule = item.cancellationRule ?? cancellationRuleFor(item.paymentPolicy);
  const guestCount = use?.guests ?? item.guests;

  function print() {
    const root = document.documentElement;
    const slip = slipRef.current;
    if (!slip) return;
    const reset = () => {
      delete root.dataset.printSlip;
      delete slip.dataset.printing;
      window.removeEventListener('afterprint', reset);
    };
    root.dataset.printSlip = 'true';
    slip.dataset.printing = 'true';
    window.addEventListener('afterprint', reset);
    window.print();
    // Some browsers return from print() without firing afterprint.
    setTimeout(reset, 0);
  }

  return (
    <section
      ref={slipRef}
      aria-label={`Phiếu xác nhận ${item.requestCode}`}
      className={`tm-confirmation-slip rounded-xl border border-[#C2D6CC] bg-[#F6FAF7] p-4 text-xs ${
        embedded ? '' : 'mt-4'
      }`}
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-sm font-extrabold text-[#174B4A]">{slipTitle(item)}</h3>
            {guestCount != null && (
              <span className="inline-flex items-center gap-1 rounded-full border border-[#C2D6CC] bg-white px-2 py-0.5 text-[11px] font-bold text-[#174B4A]">
                <span className="material-symbols-outlined text-[13px]" aria-hidden="true">group</span>
                {guestCount} khách lưu trú
              </span>
            )}
          </div>
          <p className="mt-0.5 text-[11px] text-[#5B6E69]">
            {item.requestCode} · {SERVICE_BOOKING_STATUS_LABELS[item.status] ?? item.status}
          </p>
        </div>
        <button
          type="button"
          onClick={print}
          className="inline-flex min-h-8 cursor-pointer items-center gap-1 rounded-lg border border-[#BFC9C3] bg-white px-2.5 py-1 text-xs font-bold text-[#1C2928] transition hover:border-[#174B4A] print:hidden"
        >
          <span className="material-symbols-outlined text-[14px]" aria-hidden="true">print</span>
          In / Lưu PDF
        </button>
      </div>

      {unpaidOnline ? (
        <p className="mt-2.5 rounded-lg bg-[#FEF3E2] px-3 py-2 font-medium text-[#92400E]">
          Thanh toán {formatVnd((item.amountDueOnline ?? 0) - paid)} trước hạn để xác nhận đặt chỗ.
        </p>
      ) : null}

      <dl className="mt-3 grid grid-cols-1 gap-x-5 gap-y-2.5 rounded-xl border border-[#DCE7E1] bg-white p-3.5 sm:grid-cols-2">
        <MetaItem label="Dịch vụ">
          {item.serviceName}
          {item.providerName ? ` · ${item.providerName}` : ''}
        </MetaItem>
        <MetaItem label={isVehicle ? 'Thời gian thuê' : 'Thời gian'}>
          {formatVietnamDateTime(item.startsAt)}
          {item.endsAt ? ` → ${formatVietnamDateTime(item.endsAt)}` : ''}
          {` · ${item.quantity} ${isVehicle ? 'xe' : isHotel ? 'phòng' : 'khách'}`}
        </MetaItem>
        {place || mapsHref ? (
          <MetaItem label={isVehicle ? 'Địa điểm nhận xe' : 'Địa điểm'} wide>
            {place ?? 'Xem trên bản đồ'}
            {mapsHref ? (
              <>
                {' '}
                <a
                  href={mapsHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-0.5 font-bold text-[#174B4A] underline underline-offset-2 hover:text-[#103B39] print:hidden"
                >
                  Mở Google Maps
                </a>
              </>
            ) : null}
          </MetaItem>
        ) : null}
        {!delivery && item.pickupOrArrivalInstructions ? (
          <MetaItem label={isVehicle ? 'Hướng dẫn nhận xe' : 'Hướng dẫn khi đến'} wide>
            <span className="whitespace-pre-line">{item.pickupOrArrivalInstructions}</span>
          </MetaItem>
        ) : null}
        {item.providerContactPhone || item.providerContactEmail ? (
          <MetaItem label="Liên hệ nhà cung cấp">
            {item.providerContactPhone ? (
              <a href={`tel:${item.providerContactPhone}`} className="font-bold text-[#174B4A] hover:underline">
                {item.providerContactPhone}
              </a>
            ) : null}
            {item.providerContactPhone && item.providerContactEmail ? ' · ' : null}
            {item.providerContactEmail ? (
              <a href={`mailto:${item.providerContactEmail}`} className="font-bold text-[#174B4A] hover:underline">
                {item.providerContactEmail}
              </a>
            ) : null}
          </MetaItem>
        ) : null}
        {item.contactName || item.contactPhone || item.contactEmail ? (
          <MetaItem label="Người đặt">
            {[item.contactName, item.contactPhone, item.contactEmail].filter(Boolean).join(' · ')}
          </MetaItem>
        ) : null}
        {item.specialRequest ? (
          <MetaItem label="Ghi chú của bạn" wide>
            <span className="whitespace-pre-line">{item.specialRequest}</span>
          </MetaItem>
        ) : null}
      </dl>

      <dl className="mt-2.5 space-y-1.5 rounded-xl border border-[#DCE7E1] bg-white p-3.5">
        <div className="flex justify-between gap-3">
          <dt className="font-semibold text-[#1C2928]">{item.actualAmount != null ? 'Chi phí thực tế' : 'Tổng tiền dự kiến'}</dt>
          <dd className="font-bold text-[#1C2928]">{formatVnd(total)}</dd>
        </div>
        {(item.refundAmount ?? 0) > 0 && (
          <div className="flex justify-between gap-3">
            <dt>Khoản trùng tách riêng · {item.refundStatus === 'Completed' ? 'Đã hoàn' : 'Đang đối soát'}</dt>
            <dd>{formatVnd(item.refundAmount ?? 0)}</dd>
          </div>
        )}
        {stillDueOnline > 0 ? (
          <div className="flex justify-between gap-3">
            <dt>Cần thanh toán online{item.paymentDeadline ? ` trước ${formatVietnamDateTime(item.paymentDeadline)}` : ''}</dt>
            <dd className="font-bold text-[#92400E]">{formatVnd(stillDueOnline)}</dd>
          </div>
        ) : null}
        {paid > 0 ? (
          <div className="flex justify-between gap-3">
            <dt>Đã thanh toán qua payOS cho dịch vụ</dt>
            <dd className="font-bold text-[#065F46]">{formatVnd(paid)}</dd>
          </div>
        ) : null}
        <div className="flex justify-between gap-3">
          <dt>{item.status === 'Completed' || (use && !['Ready','Delivery','Receipt'].includes(use.stage)) ? 'Phần thanh toán tại chỗ (ngoài TripMate)' : 'Còn trả tại chỗ'}</dt>
          <dd className="font-bold text-[#174B4A]">{formatVnd(dueOnSite)}</dd>
        </div>
        {deposit > 0 && item.status !== 'Completed' && (!use || ['Ready','Delivery'].includes(use.stage)) ? (
          <>
          <div className="flex justify-between gap-3 text-[#995436]">
            <dt>Tiền cọc hoàn lại (trả khi nhận {isVehicle ? 'xe' : 'phòng'}, {item.quantity} {isVehicle ? 'xe' : 'phòng'})</dt>
            <dd className="font-bold">{formatVnd(deposit)}</dd>
          </div>
          <div className="flex justify-between gap-3 border-t border-[#DCE2DD] pt-2 font-bold">
            <dt>Cần chuẩn bị khi nhận {isVehicle ? 'xe' : 'phòng'}</dt>
            <dd>{formatVnd(dueOnSite + deposit)}</dd>
          </div>
          </>
        ) : null}
        {use && use.security > 0 && !['Ready','Delivery','NoShow','Overturned'].includes(use.stage) && (
          <div className="flex justify-between gap-3">
            <dt>Bảo đảm theo biên bản nhận {isVehicle ? 'xe' : 'phòng'}</dt>
            <dd>{formatVnd(use.security)}</dd>
          </div>
        )}
        {use && !!use.lateFee && (
          <div className="flex justify-between gap-3">
            <dt>Phí trả trễ trước điều chỉnh</dt>
            <dd>{formatVnd(use.lateFee)}</dd>
          </div>
        )}
        {use && use.security > 0 && ['Condition','Repay','Refund','Payment','Closed','Resolved'].includes(use.stage) && (
          <>
            <div className="flex justify-between gap-3">
              <dt>{use.stage === 'Condition' ? 'Dự kiến khấu trừ' : 'Khấu trừ từ bảo đảm'}</dt>
              <dd>{formatVnd(use.deduction)}</dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt>{use.stage === 'Condition' ? 'Dự kiến hoàn' : use.stage === 'Refund' ? 'Tiền hoàn chờ khách xác nhận'
                : use.entries.some(entry => entry.action === 'received') ? 'Khách đã nhận tiền hoàn' : 'Bảo đảm còn phải hoàn'}</dt>
              <dd>{formatVnd(use.security - use.deduction)}</dd>
            </div>
          </>
        )}
      </dl>

      <div className="mt-2.5 rounded-xl border border-[#DCE7E1] bg-white px-3.5 py-2.5">
        <button
          type="button"
          aria-expanded={policyOpen}
          onClick={() => setPolicyOpen((open) => !open)}
          className="flex w-full cursor-pointer items-center justify-between gap-2 text-left text-xs font-bold text-[#174B4A] print:hidden"
        >
          <span className="flex flex-wrap items-center gap-1.5">
            <span className="material-symbols-outlined text-[15px]" aria-hidden="true">policy</span>
            <span>Chính sách hủy, trả trễ &amp; lưu ý</span>
            <span className="font-medium text-[#5B6E69]">
              · {rule === 'Tiered48h24h' ? 'Hủy từ 48h hoàn 100%' : 'Miễn phí hủy trước giờ hẹn'}
            </span>
          </span>
          <span className="inline-flex shrink-0 items-center gap-0.5 text-[11px] font-bold">
            {policyOpen ? 'Thu gọn' : 'Xem chi tiết'}
            <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
              {policyOpen ? 'expand_less' : 'expand_more'}
            </span>
          </span>
        </button>

        <div className={`tm-slip-policy-body space-y-2.5 ${policyOpen ? 'mt-2.5 border-t border-[#EFF2F0] pt-2.5' : 'hidden print:block'}`}>
          <ReturnTerms terms={{ securityPerUnit: 0, policy: use?.latePolicy ?? item.latePolicy }} quantity={item.quantity} vehicle={isVehicle} />
          <ServiceCancellationTerms
            rule={rule}
            providerNote={item.cancellationPolicySummary}
          />
          <p className="text-[11px] text-[#7C8E89]">
            {item.termsSavedAtUtc
              ? `Điều kiện đã chốt lúc ${formatVietnamDateTime(item.termsSavedAtUtc)}. Đối tác sửa dịch vụ sau đó không làm thay đổi đơn này.`
              : 'Đơn đặt trước khi TripMate lưu điều kiện theo đơn: địa điểm, hướng dẫn và lưu ý hiển thị theo thông tin hiện tại của đối tác.'}
          </p>
        </div>
      </div>

      <p className="mt-2 text-[11px] text-[#7C8E89]">
        Phiếu xác nhận không phải hóa đơn. Hóa đơn (nếu cần) do nhà cung cấp xuất trực tiếp.
      </p>
    </section>
  );
}
