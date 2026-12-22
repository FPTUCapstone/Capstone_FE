'use client';

import Link from 'next/link';
import { useEffect, useState, type FormEvent } from 'react';
import { VndAmountInput } from '@/components/ui/VndAmountInput';
import { formatVnd } from '@/features/hotel-service-provider/utils/formatters';
import { formatVndInputValue, validateVndAmount } from '@/lib/vndInput';
import {
  countStayNights,
  createStayOffer,
  formatStayDate,
  OFFER_MAX_PRICE,
  OFFER_NOTE_MAX_LENGTH,
  offerErrorText,
  stayLocationText,
  stayRequest,
  type ServiceOffer,
  type StayInquiry,
} from './stayApi';

interface Room {
  id: number;
  poiId: number | null;
  name: string;
  category: string;
  priceAmount: number;
  capacity: number | null;
  availabilityStatus: string;
  paymentPolicy?: 'PayAtVenue' | 'Full' | 'Deposit';
  depositPercent?: number | null;
  paymentChannelReady?: boolean;
  fulfilmentLocationLabel?: string | null;
  pickupOrArrivalInstructions?: string | null;
}

const MIN_ONLINE_AMOUNT = 2000;
const FIELD =
  'mt-1.5 block w-full rounded-xl border border-[#BFC9C3] bg-white px-3.5 py-2.5 text-sm text-[#1C2928] focus:border-[#174B4A] focus:outline-none focus:ring-3 focus:ring-[#174B4A]/10 disabled:opacity-60';
const PRICE_FIELD =
  'block w-full rounded-xl border border-[#BFC9C3] bg-white px-3.5 py-2.5 text-sm text-[#1C2928] placeholder:text-[#7C8E89] focus:border-[#174B4A] focus:outline-none focus:ring-3 focus:ring-[#174B4A]/10 disabled:opacity-60';

function paymentPolicyLabel(room: Room): string {
  if (room.paymentPolicy === 'Full') return 'Thanh toán trước toàn bộ (payOS)';
  if (room.paymentPolicy === 'Deposit') {
    return room.depositPercent ? `Đặt cọc trực tuyến ${room.depositPercent}% (chính sách cũ)` : 'Đặt cọc trực tuyến (chính sách cũ)';
  }
  return 'Thanh toán tại chỗ';
}

function estimatedOnlineAmount(room: Room, totalPrice: number): number {
  if (room.paymentPolicy === 'Full') return totalPrice;
  if (room.paymentPolicy === 'Deposit' && room.depositPercent && room.depositPercent > 0) {
    return Math.round((totalPrice * room.depositPercent) / 100);
  }
  return 0;
}

/** TM-231 S5: answer an inquiry with a priced offer for one of the hotel's open rooms of the same facility. */
export function OfferComposer({
  inquiry,
  replacesOpenOffer,
  initialOffer,
  onSent,
  onClose,
}: {
  inquiry: StayInquiry;
  replacesOpenOffer: boolean;
  initialOffer?: ServiceOffer | null;
  onSent: (offer: ServiceOffer) => void;
  onClose?: () => void;
}) {
  const [rooms, setRooms] = useState<Room[] | null>(null);
  const [loadError, setLoadError] = useState('');
  const [retry, setRetry] = useState(0);
  const [roomId, setRoomId] = useState(initialOffer ? String(initialOffer.serviceId) : '');
  const [quantity, setQuantity] = useState(initialOffer ? String(initialOffer.quantity) : '1');
  const [price, setPrice] = useState(initialOffer ? formatVndInputValue(initialOffer.totalPrice) : '');
  const [note, setNote] = useState(initialOffer?.note ?? '');
  const [error, setError] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let cancelled = false;
    stayRequest<Room[]>('/api/provider/commercial-services/manage')
      .then((items) => {
        if (cancelled) return;
        const open = (Array.isArray(items) ? items : []).filter(
          (item) =>
            item.category === 'Hotel' &&
            item.availabilityStatus === 'Available' &&
            (inquiry.poiId === undefined || item.poiId === inquiry.poiId),
        );
        setRooms(open);
        if (open.length === 1) {
          setRoomId((current) => current || String(open[0].id));
        }
      })
      .catch(() => {
        if (!cancelled) setLoadError('Không tải được danh sách phòng. Vui lòng thử lại.');
      });
    return () => {
      cancelled = true;
    };
  }, [inquiry.poiId, retry]);

  const room = rooms?.find((item) => String(item.id) === roomId);
  const nights = countStayNights(inquiry.arrival, inquiry.departure);
  const roomsNum = Number(quantity);
  const validRoomsCount = quantity.trim() !== '' && Number.isInteger(roomsNum) && roomsNum >= 1;
  const suggestedTotal =
    room && validRoomsCount && nights > 0 && room.priceAmount > 0
      ? Math.round(room.priceAmount * roomsNum * nights)
      : null;
  const canSuggest = suggestedTotal !== null && suggestedTotal >= 1 && suggestedTotal <= OFFER_MAX_PRICE;

  const priceValidation = validateVndAmount(price, {
    label: 'Tổng giá',
    required: true,
    min: 1,
    max: OFFER_MAX_PRICE,
  });
  const priceError = submitted || price.trim() !== '' ? priceValidation.error : null;

  const isOnlineRoom = room?.paymentPolicy === 'Full' || room?.paymentPolicy === 'Deposit';
  const onlineDue =
    room && priceValidation.value !== null ? estimatedOnlineAmount(room, priceValidation.value) : 0;
  const channelNotReady = Boolean(isOnlineRoom && room?.paymentChannelReady === false);
  const belowOnlineMinimum = Boolean(isOnlineRoom && onlineDue > 0 && onlineDue < MIN_ONLINE_AMOUNT);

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
    if (channelNotReady) {
      return setError('Kênh thanh toán chưa sẵn sàng. Hãy kết nối payOS trước khi gửi báo giá thanh toán trực tuyến.');
    }
    if (belowOnlineMinimum) {
      return setError('Số tiền thanh toán trực tuyến tối thiểu là 2.000 VND.');
    }
    setBusy(true);
    setError('');
    try {
      onSent(
        await createStayOffer(inquiry.id, {
          serviceId: room.id,
          quantity: rooms_,
          totalPrice: priceValidation.value,
          note,
        }),
      );
    } catch (reason) {
      setError(offerErrorText(reason));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form
      aria-label="Báo giá cho khách"
      noValidate
      onSubmit={(event) => void submit(event)}
      className="space-y-3.5 rounded-xl border border-[#DCE2DD] bg-white p-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#5B6E69]">
        <p>
          Nhận phòng: <strong className="text-[#1C2928]">{formatStayDate(inquiry.arrival)}, từ 14:00</strong> · Trả
          phòng: <strong className="text-[#1C2928]">{formatStayDate(inquiry.departure)}, trước 12:00</strong>
          {nights > 0 ? ` (${nights} đêm)` : ''}
        </p>
        <span className="rounded-full bg-[#E8F0EA] px-2.5 py-0.5 text-[11px] font-bold text-[#174B4A]">
          Gửi 1 lần · hiệu lực 24 giờ
        </span>
      </div>

      {replacesOpenOffer && (
        <p className="rounded-xl border border-[#FDE68A] bg-[#FEF3E2] px-3 py-2 text-xs font-semibold text-[#92400E]">
          Báo giá mới sẽ thay thế báo giá đang hiệu lực.
        </p>
      )}

      {loadError ? (
        <div role="alert" className="flex flex-wrap items-center gap-3 text-xs font-semibold text-[#991B1B]">
          <span>{loadError}</span>
          <button
            type="button"
            onClick={() => {
              setLoadError('');
              setRooms(null);
              setRetry((value) => value + 1);
            }}
            className="rounded-lg border border-[#991B1B] px-3 py-1 font-bold hover:bg-[#FDECEF]"
          >
            Thử lại
          </button>
        </div>
      ) : rooms === null ? (
        <p role="status" className="text-xs text-[#5B6E69]">
          Đang tải danh sách phòng…
        </p>
      ) : rooms.length === 0 ? (
        <div className="rounded-xl border border-[#FECDD3] bg-[#FDECEF] px-3.5 py-2.5 text-xs font-semibold text-[#991B1B]">
          Cơ sở chưa có phòng đang mở bán nên chưa thể gửi báo giá. Bạn có thể chuyển sang{' '}
          <strong>Nhắn tư vấn</strong> hoặc <strong>Từ chối</strong>, hoặc mở bán phòng tại mục{' '}
          <Link href="/provider/services" className="underline">
            Phòng của tôi
          </Link>
          .
        </div>
      ) : (
        <>
          <div className="space-y-2">
            <div>
              <label htmlFor={`offer-room-${inquiry.id}`} className="block text-xs font-bold text-[#1C2928]">
                Loại phòng <span className="text-[#E02D4D]">*</span>
              </label>
              <select
                id={`offer-room-${inquiry.id}`}
                className={FIELD}
                value={roomId}
                disabled={busy}
                onChange={(event) => {
                  setRoomId(event.target.value);
                  setError('');
                }}
              >
                <option value="">Chọn phòng</option>
                {rooms.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name} · {formatVnd(item.priceAmount)}/đêm
                    {item.capacity !== null ? ` · tối đa ${item.capacity} phòng` : ''}
                  </option>
                ))}
              </select>
            </div>

            {room && (
              <div className="space-y-2">
                <div className="flex flex-wrap items-center gap-2 text-[11px]">
                  <span
                    className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 font-bold ${
                      isOnlineRoom
                        ? 'border-[#BFDBFE] bg-[#EFF6FF] text-[#1D4ED8]'
                        : 'border-[#DCE2DD] bg-[#FBF9F4] text-[#475955]'
                    }`}
                  >
                    <span className="material-symbols-outlined text-[13px]" aria-hidden="true">
                      {isOnlineRoom ? 'payments' : 'storefront'}
                    </span>
                    {paymentPolicyLabel(room)}
                  </span>
                  {room.capacity !== null && (
                    <span className="text-[#5B6E69]">Cung cấp tối đa {room.capacity} phòng</span>
                  )}
                </div>

                {(stayLocationText(inquiry.facilityAddress, room.fulfilmentLocationLabel) ||
                  room.pickupOrArrivalInstructions) && (
                  <div className="rounded-xl border border-[#DCE2DD] bg-[#FBF9F4] px-3 py-2 text-[11px] text-[#3B4E4A]">
                    {stayLocationText(inquiry.facilityAddress, room.fulfilmentLocationLabel) && (
                      <p className="flex items-start gap-1.5">
                        <span className="material-symbols-outlined mt-0.5 shrink-0 text-[14px] text-[#174B4A]" aria-hidden="true">
                          location_on
                        </span>
                        <span>
                          <strong className="text-[#1C2928]">Địa điểm nhận phòng:</strong>{' '}
                          {stayLocationText(inquiry.facilityAddress, room.fulfilmentLocationLabel)}
                        </span>
                      </p>
                    )}
                    {room.pickupOrArrivalInstructions && (
                      <p className="mt-1 flex items-start gap-1.5">
                        <span className="material-symbols-outlined mt-0.5 shrink-0 text-[14px] text-[#174B4A]" aria-hidden="true">
                          info
                        </span>
                        <span>
                          <strong className="text-[#1C2928]">Hướng dẫn khi đến:</strong>{' '}
                          {room.pickupOrArrivalInstructions}
                        </span>
                      </p>
                    )}
                  </div>
                )}
              </div>
            )}

            {channelNotReady && (
              <div
                role="alert"
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#FDE68A] bg-[#FEF3E2] px-3 py-2 text-xs font-semibold text-[#92400E]"
              >
                <span>Kênh payOS chưa sẵn sàng. Hãy kết nối trước khi gửi báo giá thanh toán trực tuyến.</span>
                <Link href="/provider/payment-settings" className="font-bold underline hover:text-[#78350F]">
                  Thiết lập thanh toán
                </Link>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="sm:col-span-1">
              <label htmlFor={`offer-qty-${inquiry.id}`} className="block text-xs font-bold text-[#1C2928]">
                Số phòng <span className="text-[#E02D4D]">*</span>
              </label>
              <input
                id={`offer-qty-${inquiry.id}`}
                type="number"
                min={1}
                step={1}
                className={FIELD}
                value={quantity}
                disabled={busy}
                onChange={(event) => {
                  setQuantity(event.target.value);
                  setError('');
                }}
              />
            </div>

            <div className="sm:col-span-2">
              <label htmlFor={`offer-price-${inquiry.id}`} className="block text-xs font-bold text-[#1C2928]">
                Tổng giá (VND) <span className="text-[#E02D4D]">*</span>
              </label>
              <div className="mt-1.5">
                <VndAmountInput
                  id={`offer-price-${inquiry.id}`}
                  inputClassName={PRICE_FIELD}
                  placeholder="VD: 1.500.000"
                  value={price}
                  disabled={busy}
                  error={
                    priceError ??
                    (belowOnlineMinimum ? 'Số tiền thanh toán trực tuyến tối thiểu là 2.000 VND.' : null)
                  }
                  announceError={!error}
                  onValueChange={(next) => {
                    setPrice(next);
                    setError('');
                  }}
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
                          className="cursor-pointer rounded-md bg-[#E8F0EA] px-2 py-0.5 font-bold text-[#174B4A] transition hover:bg-[#DCE7DF] disabled:opacity-50"
                        >
                          Áp dụng
                        </button>
                      </div>
                    ) : undefined
                  }
                />
              </div>
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between gap-2">
              <label htmlFor={`offer-note-${inquiry.id}`} className="block text-xs font-bold text-[#1C2928]">
                Ghi chú cho khách
              </label>
              <span className="font-mono text-[11px] text-[#7C8E89]">
                {note.length}/{OFFER_NOTE_MAX_LENGTH}
              </span>
            </div>
            <textarea
              id={`offer-note-${inquiry.id}`}
              className={`${FIELD} min-h-[72px]`}
              maxLength={OFFER_NOTE_MAX_LENGTH}
              value={note}
              disabled={busy}
              placeholder="VD: Đã bao gồm bữa sáng buffet, hỗ trợ nhận phòng sớm nếu còn phòng trống..."
              onChange={(event) => setNote(event.target.value)}
            />
          </div>

          {room && validRoomsCount && !priceValidation.error && priceValidation.value !== null && !belowOnlineMinimum && (
            <div className="rounded-xl border border-[#C2D6CC] bg-[#F4FAF7] px-3.5 py-2.5 text-xs text-[#1C2928]">
              <p className="font-semibold text-[#065F46]">
                Tóm tắt: <span className="font-bold">{roomsNum} phòng {room.name}</span> ·{' '}
                <span className="font-mono font-bold">{formatVnd(priceValidation.value)}</span> ·{' '}
                {isOnlineRoom ? `Trả trước ${formatVnd(onlineDue)}` : 'Thanh toán tại chỗ'} · Hiệu lực 24 giờ
              </p>
            </div>
          )}
        </>
      )}

      {error && (
        <p role="alert" className="text-xs font-semibold text-[#991B1B]">
          {error}
        </p>
      )}

      <div className="flex flex-wrap items-center gap-2.5 pt-0.5">
        <button
          type="submit"
          disabled={busy || !rooms?.length}
          className="inline-flex min-h-10 cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-[#174B4A] px-4 py-2 text-sm font-bold text-white transition hover:bg-[#103B39] disabled:cursor-not-allowed disabled:opacity-50"
        >
          <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
            send
          </span>
          {busy ? 'Đang gửi báo giá…' : 'Gửi báo giá'}
        </button>
        {onClose && (
          <button
            type="button"
            disabled={busy}
            onClick={onClose}
            className="inline-flex min-h-10 cursor-pointer items-center justify-center rounded-xl border border-[#BFC9C3] bg-white px-3.5 py-2 text-xs font-bold text-[#1C2928] transition hover:border-[#174B4A] hover:text-[#174B4A] disabled:opacity-50"
          >
            Đóng
          </button>
        )}
      </div>
    </form>
  );
}
