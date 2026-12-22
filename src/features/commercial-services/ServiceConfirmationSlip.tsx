'use client';

import { ReturnTerms } from './ReturnTerms';
import { useRef } from 'react';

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

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid gap-0.5 sm:grid-cols-[10rem_1fr] sm:gap-3">
      <dt className="font-semibold text-[#1C2928]">{label}</dt>
      <dd className="break-words text-[#3B4E4A]">{children}</dd>
    </div>
  );
}

export function ServiceConfirmationSlip({ item, useStateData: use }: { item: TravelerServiceBookingItem; useStateData?: import("./ServiceOps").UseState }) {
  const slipRef = useRef<HTMLElement>(null);
  const isVehicle = item.serviceCategory === 'Vehicle';
  const delivery = use?.stage !== 'Delivery' && use?.delivery;
  const mapsHref = delivery ? 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(delivery) : serviceMapsHref(item);
  const place = delivery || item.locationAddress || item.fulfilmentLocationLabel;
  const { total, paid, stillDueOnline, dueOnSite, deposit } = slipAmounts(item);
  const unpaidOnline = item.status === 'AwaitingPayment' && (item.amountDueOnline ?? 0) > paid;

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
      className="tm-confirmation-slip mt-4 rounded-xl border border-[#C2D6CC] bg-[#F6FAF7] p-4 text-xs"
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="text-sm font-extrabold text-[#174B4A]">{slipTitle(item)}</h3>
          <p className="mt-0.5 text-[11px] text-[#5B6E69]">
            {item.requestCode} · {SERVICE_BOOKING_STATUS_LABELS[item.status] ?? item.status}
          </p>
        </div>
        <button
          type="button"
          onClick={print}
          className="min-h-9 rounded-lg border border-[#BFC9C3] bg-white px-3 py-1 text-xs font-bold text-[#1C2928] hover:border-[#174B4A] print:hidden"
        >
          In / Lưu PDF
        </button>
      </div>

      {unpaidOnline ? (
        <p className="mt-2 rounded-lg bg-[#FEF3E2] px-3 py-2 font-medium text-[#92400E]">
          Thanh toán {formatVnd((item.amountDueOnline ?? 0) - paid)} trước hạn để xác nhận đặt chỗ.
        </p>
      ) : null}

      <dl className="mt-3 space-y-2">
        <Row label="Dịch vụ">
          {item.serviceName}
          {item.providerName ? ` · ${item.providerName}` : ''}
        </Row>
        <Row label={isVehicle ? 'Thời gian thuê' : 'Thời gian'}>
          {formatVietnamDateTime(item.startsAt)}
          {item.endsAt ? ` → ${formatVietnamDateTime(item.endsAt)}` : ''}
          {` · ${item.quantity} ${isVehicle ? 'xe' : item.serviceCategory === 'Hotel' ? 'phòng' : 'khách'}`}
        </Row>
        {place || mapsHref ? (
          <Row label={isVehicle ? 'Địa điểm nhận xe' : 'Địa điểm'}>
            {place ?? 'Xem trên bản đồ'}
            {mapsHref ? (
              <>
                {' '}
                <a
                  href={mapsHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-bold text-[#174B4A] underline-offset-2 hover:underline print:hidden"
                >
                  Mở Google Maps
                </a>
              </>
            ) : null}
          </Row>
        ) : null}
        {!delivery && item.pickupOrArrivalInstructions ? (
          <Row label={isVehicle ? 'Hướng dẫn nhận xe' : 'Hướng dẫn khi đến'}>
            <span className="whitespace-pre-line">{item.pickupOrArrivalInstructions}</span>
          </Row>
        ) : null}
        {item.providerContactPhone || item.providerContactEmail ? (
          <Row label="Liên hệ nhà cung cấp">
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
          </Row>
        ) : null}
        {item.contactName || item.contactPhone || item.contactEmail ? (
          <Row label="Người đặt">
            {[item.contactName, item.contactPhone, item.contactEmail].filter(Boolean).join(' · ')}
          </Row>
        ) : null}
        {item.specialRequest ? (
          <Row label="Ghi chú của bạn">
            <span className="whitespace-pre-line">{item.specialRequest}</span>
          </Row>
        ) : null}
      </dl>

      <dl className="mt-3 space-y-1.5 border-t border-[#DCE2DD] pt-3">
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

      {(use?.guests ?? item.guests) != null && <p className="mt-2">{use?.guests ?? item.guests} khách lưu trú</p>}
      <ReturnTerms terms={{ securityPerUnit: 0, policy: use?.latePolicy ?? item.latePolicy }} quantity={item.quantity} vehicle={isVehicle}/>
      <ServiceCancellationTerms
        className="mt-3"
        rule={item.cancellationRule ?? cancellationRuleFor(item.paymentPolicy)}
        providerNote={item.cancellationPolicySummary}
      />
      <p className="mt-2 text-[11px] text-[#7C8E89]">
        {item.termsSavedAtUtc
          ? `Điều kiện đã chốt lúc ${formatVietnamDateTime(item.termsSavedAtUtc)}. Đối tác sửa dịch vụ sau đó không làm thay đổi đơn này.`
          : 'Đơn đặt trước khi TripMate lưu điều kiện theo đơn: địa điểm, hướng dẫn và lưu ý hiển thị theo thông tin hiện tại của đối tác.'}
      </p>
      <p className="mt-2 text-[11px] text-[#7C8E89]">
        Phiếu xác nhận không phải hóa đơn. Hóa đơn (nếu cần) do nhà cung cấp xuất trực tiếp.
      </p>
    </section>
  );
}
