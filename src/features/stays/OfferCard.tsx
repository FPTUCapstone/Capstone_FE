'use client';

import Link from 'next/link';
import { useState } from 'react';
import { formatDateTime, formatVnd } from '@/features/hotel-service-provider/utils/formatters';
import { ROUTES } from '@/lib/routes';
import {
  offerErrorText,
  stayLocationText,
  stayMapsHref,
  stayOfferStatus,
  withdrawStayOffer,
  type ServiceOffer,
} from './stayApi';

const STATUS_CLASS: Record<ServiceOffer['status'], string> = {
  Open: 'border-[#BFDBFE] bg-[#EFF6FF] text-[#1D4ED8]',
  Accepted: 'border-[#A7F3D0] bg-[#E6F7F0] text-[#065F46]',
  Expired: 'border-[#CBD5E1] bg-[#F1F5F9] text-[#475569]',
  Withdrawn: 'border-[#CBD5E1] bg-[#F1F5F9] text-[#475569]',
};

/** TM-231 S5: the current offer of an inquiry, with status, expiry, price and a withdraw action while it is open. */
export function OfferCard({
  offer,
  facilityAddress,
  facilityLatitude,
  facilityLongitude,
  onChanged,
}: {
  offer: ServiceOffer;
  facilityAddress?: string | null;
  facilityLatitude?: number | null;
  facilityLongitude?: number | null;
  onChanged: (updated: ServiceOffer) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const place = stayLocationText(facilityAddress, offer.fulfilmentLocationLabel);
  const mapsHref = stayMapsHref({
    latitude: facilityLatitude,
    longitude: facilityLongitude,
    address: facilityAddress,
    fulfilmentLocationLabel: offer.fulfilmentLocationLabel,
  });

  async function withdraw() {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      onChanged(await withdrawStayOffer(offer.id));
    } catch (reason) {
      setError(offerErrorText(reason));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section aria-labelledby={`offer-${offer.id}-title`} className="space-y-3 rounded-xl border border-[#DCE2DD] bg-[#FBF9F4] p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h4 id={`offer-${offer.id}-title`} className="flex items-center gap-1.5 text-sm font-bold text-[#1C2928]">
          <span className="material-symbols-outlined text-[18px] text-[#174B4A]" aria-hidden="true">
            request_quote
          </span>
          Báo giá đã gửi
        </h4>
        <span className={`inline-flex rounded-full border px-2.5 py-1 text-[11px] font-bold ${STATUS_CLASS[offer.status]}`}>
          {stayOfferStatus[offer.status]}
        </span>
      </div>
      <dl className="grid grid-cols-1 gap-2.5 text-xs sm:grid-cols-2 lg:grid-cols-4">
        <div>
          <dt className="font-semibold text-[#5B6E69]">Phòng</dt>
          <dd className="mt-0.5 font-bold text-[#1C2928]">
            {offer.quantity} phòng · {offer.serviceName}
          </dd>
        </div>
        <div>
          <dt className="font-semibold text-[#5B6E69]">Tổng giá</dt>
          <dd className="mt-0.5 font-mono font-bold text-[#1C2928]">{formatVnd(offer.totalPrice)}</dd>
        </div>
        <div>
          <dt className="font-semibold text-[#5B6E69]">Thanh toán</dt>
          <dd className="mt-0.5 font-bold text-[#1C2928]">
            {offer.amountDueOnline > 0 ? (
              <>
                Thanh toán trực tuyến: <span className="font-mono">{formatVnd(offer.amountDueOnline)}</span>
              </>
            ) : (
              'Thanh toán tại chỗ'
            )}
          </dd>
        </div>
        <div>
          <dt className="font-semibold text-[#5B6E69]">
            {offer.status === 'Open' ? 'Hiệu lực' : offer.status === 'Expired' ? 'Thời điểm hết hạn' : 'Hạn ban đầu'}
          </dt>
          <dd className="mt-0.5 font-bold text-[#1C2928]">
            {offer.status === 'Open'
              ? `Hết hạn lúc ${formatDateTime(offer.expiresAtUtc)}`
              : formatDateTime(offer.expiresAtUtc)}
          </dd>
        </div>
        {(place || mapsHref) && (
          <div className="border-t border-[#E6EBE7] pt-2 sm:col-span-2 lg:col-span-4">
            <dt className="font-semibold text-[#5B6E69]">Địa điểm nhận phòng</dt>
            <dd className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 font-semibold text-[#1C2928]">
              <span>{place ?? 'Xem trên bản đồ'}</span>
              {mapsHref && (
                <a
                  href={mapsHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-bold text-[#174B4A] underline underline-offset-2 hover:text-[#103B39]"
                >
                  Mở Google Maps
                </a>
              )}
            </dd>
          </div>
        )}
        {offer.pickupOrArrivalInstructions && (
          <div className="sm:col-span-2 lg:col-span-4">
            <dt className="font-semibold text-[#5B6E69]">Hướng dẫn khi đến</dt>
            <dd className="mt-0.5 whitespace-pre-wrap text-[#1C2928]">{offer.pickupOrArrivalInstructions}</dd>
          </div>
        )}
        {offer.note && (
          <div className="border-t border-[#E6EBE7] pt-2 sm:col-span-2 lg:col-span-4">
            <dt className="font-semibold text-[#5B6E69]">Ghi chú kèm báo giá</dt>
            <dd className="mt-0.5 whitespace-pre-wrap text-[#1C2928]">{offer.note}</dd>
          </div>
        )}
      </dl>
      {error && (
        <p role="alert" className="text-xs font-semibold text-[#991B1B]">
          {error}
        </p>
      )}
      <div className="flex flex-wrap items-center gap-2.5">
        {offer.status === 'Open' && (
          <button
            type="button"
            disabled={busy}
            onClick={() => void withdraw()}
            className="inline-flex min-h-9 cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-[#FECDD3] bg-white px-3.5 py-1.5 text-xs font-bold text-[#991B1B] transition hover:bg-[#FDECEF] disabled:opacity-50"
          >
            <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
              undo
            </span>
            {busy ? 'Đang rút báo giá…' : 'Rút báo giá'}
          </button>
        )}
        {offer.status === 'Accepted' && offer.serviceBookingId && (
          <Link
            href={ROUTES.provider.bookingDetail(offer.serviceBookingId)}
            className="inline-flex min-h-9 items-center justify-center gap-1.5 rounded-xl bg-[#174B4A] px-3.5 py-1.5 text-xs font-bold text-white transition hover:bg-[#103B39]"
          >
            <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
              open_in_new
            </span>
            Xem yêu cầu đặt phòng
          </Link>
        )}
      </div>
    </section>
  );
}
