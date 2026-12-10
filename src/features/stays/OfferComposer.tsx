'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { formatVnd } from '@/features/hotel-service-provider/utils/formatters';
import {
  createStayOffer, formatStayDate, OFFER_MAX_PRICE, OFFER_NOTE_MAX_LENGTH, offerErrorText, stayRequest,
  type ServiceOffer, type StayInquiry,
} from './stayApi';

interface Room { id: number; poiId: number | null; name: string; category: string; priceAmount: number; capacity: number | null; availabilityStatus: string }

const FIELD = 'mt-1.5 block w-full rounded-xl border border-[#BFC9C3] bg-white px-3.5 py-2.5 text-sm text-[#1C2928] focus:border-[#174B4A] focus:outline-none focus:ring-3 focus:ring-[#174B4A]/10';

/** TM-231 S5: answer an inquiry with a priced offer for one of the hotel's open rooms of the same facility. */
export function OfferComposer({
  inquiry, replacesOpenOffer, onSent, onClose,
}: { inquiry: StayInquiry; replacesOpenOffer: boolean; onSent: (offer: ServiceOffer) => void; onClose: () => void }) {
  const [rooms, setRooms] = useState<Room[] | null>(null);
  const [loadError, setLoadError] = useState('');
  const [retry, setRetry] = useState(0);
  const [roomId, setRoomId] = useState('');
  const [quantity, setQuantity] = useState('1');
  const [price, setPrice] = useState('');
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let cancelled = false;
    stayRequest<Room[]>('/api/provider/commercial-services/manage')
      .then((items) => {
        if (cancelled) return;
        const open = (Array.isArray(items) ? items : []).filter((room) =>
          room.category === 'Hotel' && room.availabilityStatus === 'Available'
          && (inquiry.poiId === undefined || room.poiId === inquiry.poiId));
        setRooms(open);
      })
      .catch(() => { if (!cancelled) setLoadError('Không tải được danh sách phòng. Vui lòng thử lại.'); });
    return () => { cancelled = true; };
  }, [inquiry.poiId, retry]);

  const room = rooms?.find((item) => String(item.id) === roomId);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const rooms_ = Number(quantity);
    const total = Number(price);
    if (!room) return setError('Vui lòng chọn phòng cho báo giá.');
    if (!Number.isInteger(rooms_) || rooms_ < 1) return setError('Số phòng phải là số nguyên từ 1 trở lên.');
    if (room.capacity !== null && rooms_ > room.capacity) return setError(`Loại phòng này chỉ có tối đa ${room.capacity} phòng.`);
    if (price.trim() === '' || !Number.isInteger(total) || total < 1 || total > OFFER_MAX_PRICE) {
      return setError('Tổng giá phải là số nguyên VND lớn hơn 0 và không quá 9.999.999.999.');
    }
    setBusy(true); setError('');
    try {
      onSent(await createStayOffer(inquiry.id, { serviceId: room.id, quantity: rooms_, totalPrice: total, note }));
    } catch (reason) {
      setError(offerErrorText(reason));
    } finally { setBusy(false); }
  }

  return (
    <form aria-label="Báo giá cho khách" noValidate onSubmit={(event) => void submit(event)} className="space-y-3 rounded-xl border border-[#DCE2DD] bg-white p-4">
      <p className="text-xs text-[#5B6E69]">
        Nhận phòng: <strong>{formatStayDate(inquiry.arrival)}, từ 14:00</strong> · Trả phòng: <strong>{formatStayDate(inquiry.departure)}, trước 12:00</strong>
      </p>
      {replacesOpenOffer && (
        <p className="rounded-xl border border-[#FDE68A] bg-[#FEF3E2] px-3 py-2 text-xs font-semibold text-[#92400E]">
          Báo giá mới sẽ thay thế báo giá đang hiệu lực.
        </p>
      )}
      {loadError ? (
        <div role="alert" className="flex flex-wrap items-center gap-3 text-xs font-semibold text-[#991B1B]">
          <span>{loadError}</span>
          <button type="button" onClick={() => { setLoadError(''); setRooms(null); setRetry((value) => value + 1); }} className="rounded-lg border border-[#991B1B] px-3 py-1">Thử lại</button>
        </div>
      ) : rooms === null ? (
        <p role="status" className="text-xs text-[#5B6E69]">Đang tải danh sách phòng…</p>
      ) : rooms.length === 0 ? (
        <p className="text-xs font-semibold text-[#991B1B]">Cơ sở chưa có phòng đang mở bán nên chưa thể gửi báo giá.</p>
      ) : (
        <>
          <div>
            <label htmlFor={`offer-room-${inquiry.id}`} className="block text-xs font-bold text-[#1C2928]">Loại phòng <span className="text-[#E02D4D]">*</span></label>
            <select id={`offer-room-${inquiry.id}`} className={FIELD} value={roomId} disabled={busy} onChange={(event) => { setRoomId(event.target.value); setError(''); }}>
              <option value="">Chọn phòng</option>
              {rooms.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name} · {formatVnd(item.priceAmount)}/đêm{item.capacity !== null ? ` · tối đa ${item.capacity} phòng` : ''}
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor={`offer-qty-${inquiry.id}`} className="block text-xs font-bold text-[#1C2928]">Số phòng <span className="text-[#E02D4D]">*</span></label>
              <input id={`offer-qty-${inquiry.id}`} type="number" min={1} step={1} className={FIELD} value={quantity} disabled={busy} onChange={(event) => { setQuantity(event.target.value); setError(''); }} />
            </div>
            <div>
              <label htmlFor={`offer-price-${inquiry.id}`} className="block text-xs font-bold text-[#1C2928]">Tổng giá (VND) <span className="text-[#E02D4D]">*</span></label>
              <input id={`offer-price-${inquiry.id}`} type="number" min={1} step={1} className={FIELD} value={price} disabled={busy} onChange={(event) => { setPrice(event.target.value); setError(''); }} />
            </div>
          </div>
          <div>
            <label htmlFor={`offer-note-${inquiry.id}`} className="block text-xs font-bold text-[#1C2928]">Ghi chú cho khách</label>
            <textarea id={`offer-note-${inquiry.id}`} className={`${FIELD} min-h-[72px]`} maxLength={OFFER_NOTE_MAX_LENGTH} value={note} disabled={busy} onChange={(event) => setNote(event.target.value)} />
          </div>
        </>
      )}
      {error && <p role="alert" className="text-xs font-semibold text-[#991B1B]">{error}</p>}
      <div className="flex flex-wrap items-center gap-2.5">
        <button type="submit" disabled={busy || !rooms?.length} className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#174B4A] px-4 py-2.5 text-sm font-bold text-white transition hover:bg-[#103B39] disabled:cursor-not-allowed disabled:opacity-50">
          {busy ? 'Đang gửi báo giá…' : 'Gửi báo giá'}
        </button>
        <button type="button" disabled={busy} onClick={onClose} className="inline-flex items-center justify-center rounded-xl border border-[#BFC9C3] bg-white px-3.5 py-2 text-xs font-bold text-[#1C2928] disabled:opacity-50">Đóng</button>
      </div>
    </form>
  );
}
