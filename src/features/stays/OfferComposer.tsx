'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { VndAmountInput } from '@/components/ui/VndAmountInput';
import { formatVnd } from '@/features/hotel-service-provider/utils/formatters';
import { formatVndInputValue, validateVndAmount } from '@/lib/vndInput';
import {
  countStayNights, createStayOffer, formatStayDate, OFFER_MAX_PRICE, OFFER_NOTE_MAX_LENGTH, offerErrorText, stayRequest,
  type ServiceOffer, type StayInquiry,
} from './stayApi';

interface Room { id: number; poiId: number | null; name: string; category: string; priceAmount: number; capacity: number | null; availabilityStatus: string }

const FIELD = 'mt-1.5 block w-full rounded-xl border border-[#BFC9C3] bg-white px-3.5 py-2.5 text-sm text-[#1C2928] focus:border-[#174B4A] focus:outline-none focus:ring-3 focus:ring-[#174B4A]/10';
const PRICE_FIELD = 'block w-full rounded-xl border border-[#BFC9C3] bg-white px-3.5 py-2.5 text-sm text-[#1C2928] placeholder:text-[#7C8E89] focus:border-[#174B4A] focus:outline-none focus:ring-3 focus:ring-[#174B4A]/10 disabled:opacity-60';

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
  const [submitted, setSubmitted] = useState(false);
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
  const nights = countStayNights(inquiry.arrival, inquiry.departure);
  const roomsNum = Number(quantity);
  const validRoomsCount = quantity.trim() !== '' && Number.isInteger(roomsNum) && roomsNum >= 1;
  const suggestedTotal =
    room && validRoomsCount && nights > 0 && room.priceAmount > 0
      ? Math.round(room.priceAmount * roomsNum * nights)
      : null;
  const canSuggest =
    suggestedTotal !== null && suggestedTotal >= 1 && suggestedTotal <= OFFER_MAX_PRICE;

  const priceValidation = validateVndAmount(price, {
    label: 'Tổng giá',
    required: true,
    min: 1,
    max: OFFER_MAX_PRICE,
  });
  const priceError = submitted || price.trim() !== '' ? priceValidation.error : null;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setSubmitted(true);
    const rooms_ = Number(quantity);
    if (!room) return setError('Vui lòng chọn phòng cho báo giá.');
    if (quantity.trim() === '' || !Number.isInteger(rooms_) || rooms_ < 1) {
      return setError('Số phòng phải là số nguyên từ 1 trở lên.');
    }
    if (room.capacity !== null && rooms_ > room.capacity) {
      return setError(`Loại phòng này chỉ có tối đa ${room.capacity} phòng.`);
    }
    if (priceValidation.error || priceValidation.value === null) {
      setError('');
      return;
    }
    setBusy(true); setError('');
    try {
      onSent(await createStayOffer(inquiry.id, {
        serviceId: room.id,
        quantity: rooms_,
        totalPrice: priceValidation.value,
        note,
      }));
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
              <VndAmountInput
                id={`offer-price-${inquiry.id}`}
                inputClassName={PRICE_FIELD}
                placeholder="VD: 1.500.000"
                value={price}
                disabled={busy}
                error={priceError}
                announceError={!error}
                onValueChange={(next) => { setPrice(next); setError(''); }}
                helperText={
                  canSuggest ? (
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#5B6E69]">
                      <span>
                        Gợi ý theo đơn giá phòng:{' '}
                        <strong className="font-semibold text-[#1C2928]">{formatVnd(suggestedTotal)}</strong>{' '}
                        ({roomsNum} phòng × {nights} đêm)
                      </span>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => {
                          setPrice(formatVndInputValue(suggestedTotal));
                          setError('');
                        }}
                        className="cursor-pointer font-bold text-[#174B4A] hover:underline disabled:opacity-50"
                      >
                        Áp dụng
                      </button>
                    </div>
                  ) : undefined
                }
              />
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
