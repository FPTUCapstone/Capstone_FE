'use client';

import { ReturnTerms } from '../commercial-services/ReturnTerms';
import Link from 'next/link';
import { useState } from 'react';

import { ConfirmationDialog } from '@/components/ui/ConfirmationDialog';
import { formatDateTime, formatVnd } from '@/features/hotel-service-provider/utils/formatters';
import { ROUTES } from '@/lib/routes';

import { acceptStayOffer, stayOfferStatus, travelerOfferErrorText, type ServiceOffer } from './stayApi';

const TRAVELER_STATUS = { ...stayOfferStatus, Accepted: 'Bạn đã chấp nhận' };

/** TM-231 SB-13: the hotel's current offer as the traveler sees it, with the accept action while it is open. */
export function TravelerOfferCard({ offer, facilityName, onChanged }: {
  offer: ServiceOffer;
  facilityName: string;
  /** Called after an accept, and after a refusal because the offer may have been replaced or closed. */
  onChanged: () => void;
}) {
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const prepaid = offer.amountDueOnline > 0;

  async function accept() {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      if (offer.returnTerms?.code) await acceptStayOffer(offer.id, offer.returnTerms.code);
      else await acceptStayOffer(offer.id);
    } catch (reason) {
      setError(travelerOfferErrorText(reason));
    } finally {
      setBusy(false);
      setConfirming(false);
      onChanged();
    }
  }

  return (
    <section aria-labelledby={`traveler-offer-${offer.id}`} className="space-y-3 rounded-xl border border-[#C2D6CC] bg-[#F4FAF7] p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 id={`traveler-offer-${offer.id}`} className="text-sm font-bold text-[#1C2928]">Báo giá từ cơ sở</h3>
        <span className="inline-flex rounded-full border border-[#C2D6CC] bg-white px-2.5 py-1 text-[11px] font-bold text-[#174B4A]">
          {TRAVELER_STATUS[offer.status]}
        </span>
      </div>
      <dl className="grid grid-cols-1 gap-2 text-xs sm:grid-cols-2">
        <div><dt className="font-semibold text-[#5B6E69]">Phòng</dt><dd className="font-bold text-[#1C2928]">{offer.quantity} phòng · {offer.serviceName}</dd></div>
        <div><dt className="font-semibold text-[#5B6E69]">Tổng giá</dt><dd className="font-bold text-[#1C2928]">{formatVnd(offer.totalPrice)}</dd></div>
        <div><dt className="font-semibold text-[#5B6E69]">Nhận phòng – trả phòng</dt><dd className="font-bold text-[#1C2928]">{formatDateTime(offer.startsAtUtc)} – {formatDateTime(offer.endsAtUtc)}</dd></div>
        <div><dt className="font-semibold text-[#5B6E69]">Thanh toán</dt><dd className="font-bold text-[#1C2928]">{prepaid ? `Trực tuyến ${formatVnd(offer.amountDueOnline)} sau khi chấp nhận` : 'Thanh toán tại chỗ'}</dd></div>
        {offer.status === 'Open' && <div className="sm:col-span-2"><dt className="font-semibold text-[#5B6E69]">Hiệu lực</dt><dd className="font-bold text-[#1C2928]">Đến {formatDateTime(offer.expiresAtUtc)}</dd></div>}
        {offer.note && <div className="sm:col-span-2"><dt className="font-semibold text-[#5B6E69]">Ghi chú</dt><dd className="whitespace-pre-wrap text-[#1C2928]">{offer.note}</dd></div>}
      </dl>
      {error && <p role="alert" className="text-xs font-semibold text-[#991B1B]">{error}</p>}
      {offer.status === 'Open' && <ReturnTerms terms={offer.returnTerms} quantity={offer.quantity}/>}
      {offer.status === 'Open' && (
        <button type="button" onClick={() => { setError(''); setConfirming(true); }}
          className="inline-flex min-h-10 items-center justify-center rounded-xl bg-[#174B4A] px-4 py-2 text-xs font-bold text-white transition hover:bg-[#103B39]">
          Chấp nhận báo giá
        </button>
      )}
      {offer.status === 'Accepted' && (
        <Link href={offer.serviceBookingId ? ROUTES.serviceRequests + '#service-booking-' + offer.serviceBookingId : ROUTES.serviceRequests}
          className="inline-flex min-h-10 items-center justify-center rounded-xl bg-[#174B4A] px-4 py-2 text-xs font-bold text-white transition hover:bg-[#103B39]">
          Xem trạng thái đặt phòng
        </Link>
      )}
      {confirming && (
        <ConfirmationDialog
          title={`Chấp nhận báo giá của ${facilityName}?`}
          pending={busy}
          onCancel={() => setConfirming(false)}
          onConfirm={() => void accept()}
          confirmLabel="Chấp nhận"
          cancelLabel="Xem lại"
          pendingLabel="Đang chấp nhận..."
        >
          <ReturnTerms terms={offer.returnTerms} quantity={offer.quantity}/>
          <p>{offer.quantity} phòng {offer.serviceName}, tổng {formatVnd(offer.totalPrice)}.</p>
          <p>
            {prepaid
              ? `Sau khi chấp nhận, bạn thanh toán trực tuyến ${formatVnd(offer.amountDueOnline)} trong vòng 24 giờ (và trước giờ nhận phòng) để giữ phòng.`
              : 'Phòng được xác nhận ngay. Bạn thanh toán tại cơ sở.'}
          </p>
        </ConfirmationDialog>
      )}
    </section>
  );
}
