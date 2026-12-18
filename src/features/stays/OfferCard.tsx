'use client';

import Link from 'next/link';
import { useState } from 'react';
import { formatDateTime, formatVnd } from '@/features/hotel-service-provider/utils/formatters';
import { ROUTES } from '@/lib/routes';
import { offerErrorText, stayOfferStatus, withdrawStayOffer, type ServiceOffer } from './stayApi';

const STATUS_CLASS: Record<ServiceOffer['status'], string> = {
  Open: 'border-[#BFDBFE] bg-[#EFF6FF] text-[#1D4ED8]',
  Accepted: 'border-[#A7F3D0] bg-[#E6F7F0] text-[#065F46]',
  Expired: 'border-[#CBD5E1] bg-[#F1F5F9] text-[#475569]',
  Withdrawn: 'border-[#CBD5E1] bg-[#F1F5F9] text-[#475569]',
};

/** TM-231 S5: the current offer of an inquiry, with status, expiry, price and a withdraw action while it is open. */
export function OfferCard({ offer, onChanged }: { offer: ServiceOffer; onChanged: (updated: ServiceOffer) => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function withdraw() {
    if (busy) return;
    setBusy(true); setError('');
    try {
      onChanged(await withdrawStayOffer(offer.id));
    } catch (reason) {
      setError(offerErrorText(reason));
    } finally { setBusy(false); }
  }

  return (
    <section aria-labelledby={`offer-${offer.id}-title`} className="space-y-3 rounded-xl border border-[#DCE2DD] bg-[#FBF9F4] p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h4 id={`offer-${offer.id}-title`} className="text-sm font-bold text-[#1C2928]">Báo giá đã gửi</h4>
        <span className={`inline-flex rounded-full border px-2.5 py-1 text-[11px] font-bold ${STATUS_CLASS[offer.status]}`}>
          {stayOfferStatus[offer.status]}
        </span>
      </div>
      <dl className="grid grid-cols-1 gap-2 text-xs sm:grid-cols-2">
        <div><dt className="font-semibold text-[#5B6E69]">Phòng</dt><dd className="font-bold text-[#1C2928]">{offer.quantity} phòng · {offer.serviceName}</dd></div>
        <div><dt className="font-semibold text-[#5B6E69]">Tổng giá</dt><dd className="font-mono font-bold text-[#1C2928]">{formatVnd(offer.totalPrice)}</dd></div>
        <div>
          <dt className="font-semibold text-[#5B6E69]">Thanh toán</dt>
          <dd className="font-bold text-[#1C2928]">
            {offer.amountDueOnline > 0 ? <>Thanh toán trực tuyến: <span className="font-mono">{formatVnd(offer.amountDueOnline)}</span></> : 'Thanh toán tại chỗ'}
          </dd>
        </div>
        <div><dt className="font-semibold text-[#5B6E69]">Hiệu lực</dt><dd className="font-bold text-[#1C2928]">Hết hạn lúc {formatDateTime(offer.expiresAtUtc)}</dd></div>
        {offer.note && <div className="sm:col-span-2"><dt className="font-semibold text-[#5B6E69]">Ghi chú</dt><dd className="whitespace-pre-wrap text-[#1C2928]">{offer.note}</dd></div>}
      </dl>
      {error && <p role="alert" className="text-xs font-semibold text-[#991B1B]">{error}</p>}
      {offer.status === 'Open' && (
        <button type="button" disabled={busy} onClick={() => void withdraw()}
          className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#FECDD3] bg-white px-3.5 py-2 text-xs font-bold text-[#991B1B] transition hover:bg-[#FDECEF] disabled:opacity-50">
          {busy ? 'Đang rút báo giá…' : 'Rút báo giá'}
        </button>
      )}
      {offer.status === 'Accepted' && offer.serviceBookingId && (
        <Link href={ROUTES.provider.bookingDetail(offer.serviceBookingId)} className="inline-flex text-xs font-bold text-[#174B4A] underline">
          Xem yêu cầu đặt phòng
        </Link>
      )}
    </section>
  );
}
