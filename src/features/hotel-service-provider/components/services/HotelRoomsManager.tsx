'use client';

import { LateFeeFields, feeFields, validateLateFeeFields } from './LateFeeFields';

import { useState, type FormEvent } from 'react';
import { VndAmountInput } from '@/components/ui/VndAmountInput';
import { formatVndInputValue, validateVndAmount } from '@/lib/vndInput';
import { formatVnd } from '../../utils/formatters';
import { PaymentPolicyPanel } from './PaymentPolicyPanel';

export interface HotelRoom {
  refundableDepositAmount?: number | null;
  coverImageUrl?: string | null;
  fulfilmentLocationLabel?: string | null;
  pickupOrArrivalInstructions?: string | null;
  id: number;
  poiId: number | null;
  poiName: string | null;
  name: string;
  category: string;
  description: string | null;
  priceAmount: number;
  currencyCode: string;
  priceUnit: string;
  priceIncludesTax: boolean;
  capacity: number | null;
  availabilityStatus: 'Available' | 'Unavailable' | string;
  cancellationPolicySummary: string | null;
  attributes: Record<string, unknown>;
}

interface LinkedPoi { poiId: number; name: string }

const MAX_PRICE = 999_999_999;
const MAX_ROOMS = 10_000;
const FIELD = 'mt-1.5 block w-full rounded-xl border border-[#BFC9C3] bg-white px-3.5 py-2.5 text-sm text-[#1C2928] focus:border-[#174B4A] focus:outline-none focus:ring-2 focus:ring-[#174B4A]/10 disabled:opacity-60';
const MONEY_FIELD = 'block w-full rounded-xl border border-[#BFC9C3] bg-white px-3.5 py-2.5 text-sm text-[#1C2928] placeholder:text-[#7C8E89] focus:border-[#174B4A] focus:outline-none focus:ring-2 focus:ring-[#174B4A]/10 disabled:opacity-60';
const BUTTON = 'inline-flex min-h-11 items-center justify-center rounded-xl bg-[#174B4A] px-5 py-2.5 text-sm font-bold text-white transition hover:bg-[#103B39] disabled:cursor-not-allowed disabled:opacity-60';

interface FormState {
  fees: ReturnType<typeof feeFields>; security: string;
  poiId: string; name: string; description: string; price: string; rooms: string; availability: 'Available' | 'Unavailable';
  priceIncludesTax: boolean; roomType: string; beds: string; cancellation: string;
}
const blank = (poiId?: number): FormState => ({
  fees: feeFields(), security: '',
  poiId: poiId ? String(poiId) : '', name: '', description: '', price: '', rooms: '1', availability: 'Available',
  priceIncludesTax: false, roomType: '', beds: '', cancellation: '',
});
const fromRoom = (room: HotelRoom, fallbackPoi?: number): FormState => ({
  fees: feeFields(room.attributes ?? {}),
  security: room.attributes?.hotelSecurityEnabled === true ? formatVndInputValue(room.refundableDepositAmount) : '',
  poiId: room.poiId ? String(room.poiId) : fallbackPoi ? String(fallbackPoi) : '', name: room.name, description: room.description ?? '',
  price: formatVndInputValue(room.priceAmount), rooms: room.capacity != null ? String(room.capacity) : '', availability: room.availabilityStatus === 'Unavailable' ? 'Unavailable' : 'Available',
  priceIncludesTax: room.priceIncludesTax, roomType: typeof room.attributes?.roomType === 'string' ? room.attributes.roomType : '',
  beds: room.attributes?.beds != null ? String(room.attributes.beds) : '', cancellation: room.cancellationPolicySummary ?? '',
});

/**
 * Rooms of a Hotel Service Provider. A room is a commercial service priced per night whose room count caps how many
 * rooms one request can ask for; it has no availability slots and no cover photo (photos stay with the stay listing).
 */
export function HotelRoomsManager({ pois, initialRooms }: { pois: LinkedPoi[]; initialRooms: HotelRoom[] }) {
  const [rooms, setRooms] = useState(initialRooms);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [form, setForm] = useState<FormState>(() => blank(pois[0]?.poiId));
  const [submitted, setSubmitted] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const t = {
        title: 'Loại phòng của tôi', formName: 'Thông tin loại phòng', empty: 'Chưa có loại phòng nào',
        emptyHint: 'Tạo loại phòng đầu tiên để du khách có thể nhận báo giá và đặt phòng.', list: 'Danh sách loại phòng',
        facility: 'Cơ sở lưu trú', name: 'Tên loại phòng', description: 'Mô tả', price: 'Giá mỗi đêm (VND)', rooms: 'Số phòng',
        roomsHint: 'Số phòng tối đa của loại này; một yêu cầu không thể đặt vượt số này.', status: 'Trạng thái bán', on: 'Đang bán', off: 'Tạm ngưng bán',
        tax: 'Giá đã gồm thuế', roomType: 'Hạng phòng', beds: 'Số giường', cancellation: 'Lưu ý cho khách (không thay đổi mức hoàn tiền)', perNight: '/ đêm', roomsUnit: 'phòng',
        create: 'Tạo loại phòng', save: 'Lưu loại phòng', saving: 'Đang lưu…', edit: 'Chỉnh sửa', newRoom: 'Thêm loại phòng mới',
        noPoi: 'Tài khoản chưa có cơ sở lưu trú liên kết. Vui lòng liên hệ TripMate để được liên kết cơ sở.',
        needName: 'Vui lòng nhập tên loại phòng.',
        needRooms: `Số phòng phải là số nguyên từ 1 đến ${MAX_ROOMS.toLocaleString('vi-VN')}.`, needBeds: 'Số giường phải là số nguyên từ 1 trở lên.',
        saveFail: 'Không thể lưu loại phòng. Vui lòng kiểm tra lại thông tin.', created: (n: string) => `Đã tạo loại phòng "${n}". Bạn có thể đặt chính sách thanh toán bên dưới.`,
        updated: (n: string) => `Đã cập nhật loại phòng "${n}".`,
      };

  const priceValidation = validateVndAmount(form.price, {
    label: 'Giá mỗi đêm',
    required: true,
    min: 1,
    max: MAX_PRICE,
  });
  const securityValidation = validateVndAmount(form.security, {
    label: 'Tiền bảo đảm',
    required: false,
    min: 1,
    max: MAX_PRICE,
  });
  const lateFeeValidation = validateLateFeeFields(form.fees);

  const priceError = submitted || form.price.trim() !== '' ? priceValidation.error : null;
  const securityError = form.security.trim() !== '' ? securityValidation.error : null;
  const activeAlertKey = error
    ? null
    : priceError
    ? 'price'
    : securityError
    ? 'security'
    : lateFeeValidation.errors.rate
    ? 'rate'
    : lateFeeValidation.errors.grace
    ? 'grace'
    : lateFeeValidation.errors.cap
    ? 'cap'
    : null;

  function startCreate() {
    setEditingId(null); setForm(blank(pois[0]?.poiId)); setSubmitted(false); setError(''); setNotice('');
  }
  function startEdit(room: HotelRoom) {
    setEditingId(room.id); setForm(fromRoom(room, pois[0]?.poiId)); setSubmitted(false); setError(''); setNotice('');
  }
  const change = <K extends keyof FormState>(key: K, value: FormState[K]) => { setForm((current) => ({ ...current, [key]: value })); setError(''); };

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    setSubmitted(true);
    const name = form.name.trim();
    const count = Number(form.rooms);
    const beds = form.beds.trim() === '' ? null : Number(form.beds);
    if (!name) return setError(t.needName);
    if (priceValidation.error || priceValidation.value === null) {
      setError('');
      return;
    }
    if (form.rooms.trim() === '' || !Number.isInteger(count) || count < 1 || count > MAX_ROOMS) return setError(t.needRooms);
    if (beds !== null && (!Number.isInteger(beds) || beds < 1)) return setError(t.needBeds);
    if (securityValidation.error) {
      setError('');
      return;
    }
    if (!lateFeeValidation.attributes) {
      setError('');
      return;
    }

    const security = securityValidation.value;
    const existing = rooms.find(room => room.id === editingId);
    const attributes: Record<string, unknown> = { ...existing?.attributes };
    for (const key of ['roomType','beds','lateFeePerHour','lateGraceMinutes','lateFeeCap','hotelSecurityEnabled']) delete attributes[key];
    Object.assign(attributes, lateFeeValidation.attributes);
    if (security !== null) attributes.hotelSecurityEnabled = true;
    if (form.roomType.trim()) attributes.roomType = form.roomType.trim();
    if (beds !== null) attributes.beds = beds;
    const payload = {
      poiId: Number(form.poiId), name, description: form.description.trim() || null, priceAmount: priceValidation.value, priceUnit: 'PerNight', capacity: count,
      availabilityStatus: form.availability, priceIncludesTax: form.priceIncludesTax, refundableDepositAmount: security,
      coverImageUrl: existing?.coverImageUrl ?? null, fulfilmentLocationLabel: existing?.fulfilmentLocationLabel ?? null,
      pickupOrArrivalInstructions: existing?.pickupOrArrivalInstructions ?? null, cancellationPolicySummary: form.cancellation.trim() || null,
      attributes: Object.keys(attributes).length ? attributes : null,
    };
    const isEdit = editingId !== null;
    setSaving(true); setError(''); setNotice('');
    try {
      const response = await fetch(isEdit ? `/api/provider/commercial-services/${editingId}` : '/api/provider/commercial-services', {
        method: isEdit ? 'PUT' : 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload),
      });
      if (!response.ok) {
        const body = await response.json().catch(() => null);
        throw new Error(body && typeof body.title === 'string' && body.title.trim() ? body.title.trim() : t.saveFail);
      }
      const saved = (await response.json()) as HotelRoom;
      setRooms((current) => (isEdit ? current.map((item) => (item.id === saved.id ? saved : item)) : [saved, ...current]));
      setEditingId(saved.id);
      setForm(fromRoom(saved, pois[0]?.poiId));
      setSubmitted(false);
      setNotice(isEdit ? t.updated(saved.name) : t.created(saved.name));
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : t.saveFail);
    } finally { setSaving(false); }
  }

  return (
    <section className="space-y-5" aria-labelledby="hotel-rooms-title">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="hotel-rooms-title" className="text-lg font-extrabold text-[#1C2928]">{t.title}</h2>
        {editingId !== null && <button type="button" onClick={startCreate} className="rounded-xl border border-[#BFC9C3] bg-white px-3.5 py-2 text-xs font-bold text-[#1C2928]">{t.newRoom}</button>}
      </div>
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-5">
        <div className="lg:col-span-2">
          {rooms.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[#BFC9C3] bg-white p-6 text-center">
              <h3 className="text-sm font-bold text-[#1C2928]">{t.empty}</h3>
              <p className="mt-1 text-xs text-[#5B6E69]">{t.emptyHint}</p>
            </div>
          ) : (
            <ul aria-label={t.list} className="space-y-3">
              {rooms.map((room) => (
                <li key={room.id} className={`rounded-2xl border bg-white p-4 ${editingId === room.id ? 'border-[#174B4A] ring-2 ring-[#174B4A]/15' : 'border-[#DCE2DD]'}`}>
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-extrabold text-[#1C2928]">{room.name}</p>
                      <p className="mt-0.5 text-xs text-[#5B6E69]">{formatVnd(room.priceAmount)} {t.perNight}</p>
                    </div>
                    <span className={`shrink-0 rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${room.availabilityStatus === 'Available' ? 'border-[#A7F3D0] bg-[#E6F7F0] text-[#065F46]' : 'border-[#CBD5E1] bg-[#F1F5F9] text-[#475569]'}`}>
                      {room.availabilityStatus === 'Available' ? t.on : t.off}
                    </span>
                  </div>
                  <p className="mt-2 text-xs text-[#5B6E69]">{room.capacity ?? 0} {t.roomsUnit}</p>
                  <button type="button" aria-label={`${t.edit} ${room.name}`} onClick={() => startEdit(room)} className="mt-3 rounded-lg border border-[#BFC9C3] px-3 py-1.5 text-xs font-bold text-[#174B4A]">{t.edit}</button>
                </li>
              ))}
            </ul>
          )}
        </div>
        <div className="space-y-5 lg:col-span-3">
          <form aria-label={t.formName} noValidate onSubmit={(event) => void submit(event)} className="space-y-4 rounded-2xl border border-[#DCE2DD] bg-white p-5 shadow-xs sm:p-6">
            {pois.length === 0 && <p className="rounded-xl bg-[#FEF3E2] px-4 py-3 text-xs font-semibold text-[#92400E]">{t.noPoi}</p>}
            {pois.length > 1 && (
              <div>
                <label htmlFor="hotel-room-poi" className="block text-xs font-bold text-[#1C2928]">{t.facility}</label>
                <select id="hotel-room-poi" className={FIELD} value={form.poiId} disabled={saving || editingId !== null} onChange={(event) => change('poiId', event.target.value)}>
                  {pois.map((poi) => <option key={poi.poiId} value={poi.poiId}>{poi.name}</option>)}
                </select>
              </div>
            )}
            <div>
              <label htmlFor="hotel-room-name" className="block text-xs font-bold text-[#1C2928]">{t.name} <span className="text-[#E02D4D]">*</span></label>
              <input id="hotel-room-name" className={FIELD} maxLength={200} value={form.name} disabled={saving} onChange={(event) => change('name', event.target.value)} />
            </div>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="hotel-room-price" className="block text-xs font-bold text-[#1C2928]">{t.price} <span className="text-[#E02D4D]">*</span></label>
                <VndAmountInput
                  id="hotel-room-price"
                  inputClassName={MONEY_FIELD}
                  placeholder="VD: 1.200.000"
                  value={form.price}
                  disabled={saving}
                  error={priceError}
                  announceError={activeAlertKey === 'price'}
                  onValueChange={(next) => change('price', next)}
                />
              </div>
              <div>
                <label htmlFor="hotel-room-count" className="block text-xs font-bold text-[#1C2928]">{t.rooms} <span className="text-[#E02D4D]">*</span></label>
                <input id="hotel-room-count" type="number" inputMode="numeric" className={FIELD} value={form.rooms} disabled={saving} aria-describedby="hotel-room-count-hint" onChange={(event) => change('rooms', event.target.value)} />
                <p id="hotel-room-count-hint" className="mt-1 text-[11px] text-[#5B6E69]">{t.roomsHint}</p>
              </div>
              <div>
                <label htmlFor="hotel-room-class" className="block text-xs font-bold text-[#1C2928]">{t.roomType}</label>
                <input id="hotel-room-class" className={FIELD} maxLength={100} value={form.roomType} disabled={saving} onChange={(event) => change('roomType', event.target.value)} />
              </div>
              <div>
                <label htmlFor="hotel-room-beds" className="block text-xs font-bold text-[#1C2928]">{t.beds}</label>
                <input id="hotel-room-beds" type="number" inputMode="numeric" className={FIELD} value={form.beds} disabled={saving} onChange={(event) => change('beds', event.target.value)} />
              </div>
              <div>
                <label htmlFor="hotel-room-status" className="block text-xs font-bold text-[#1C2928]">{t.status}</label>
                <select id="hotel-room-status" className={FIELD} value={form.availability} disabled={saving} onChange={(event) => change('availability', event.target.value as FormState['availability'])}>
                  <option value="Available">{t.on}</option>
                  <option value="Unavailable">{t.off}</option>
                </select>
              </div>
              <label className="mt-6 flex items-center gap-2 text-xs font-bold text-[#1C2928]">
                <input type="checkbox" checked={form.priceIncludesTax} disabled={saving} onChange={(event) => change('priceIncludesTax', event.target.checked)} />
                {t.tax}
              </label>
            </div>
            <div>
              <label htmlFor="hotel-room-security" className="block text-xs font-bold text-slate-900">Bảo đảm hoàn lại mỗi phòng (VND)</label>
              <VndAmountInput
                id="hotel-room-security"
                inputClassName={MONEY_FIELD}
                placeholder="Không thu bảo đảm"
                value={form.security}
                disabled={saving}
                error={securityError}
                announceError={activeAlertKey === 'security'}
                aria-describedby="hotel-room-security-hint"
                onValueChange={(next) => change('security', next)}
              />
              <p id="hotel-room-security-hint" className="mt-1.5 text-xs text-slate-600">Thu khi nhận phòng, một lần cho cả kỳ ở. Hoàn số dư sau khi chốt biên bản trả phòng. Để trống nếu không thu.</p>
            </div>
            <LateFeeFields
              fields={form.fees}
              onChange={(next) => change('fees', next)}
              disabled={saving}
              unit="phòng"
              errors={lateFeeValidation.errors}
              announceErrorField={
                activeAlertKey === 'rate' || activeAlertKey === 'grace' || activeAlertKey === 'cap'
                  ? activeAlertKey
                  : null
              }
            />
            <div>
              <label htmlFor="hotel-room-desc" className="block text-xs font-bold text-[#1C2928]">{t.description}</label>
              <textarea id="hotel-room-desc" className={`${FIELD} min-h-[72px]`} maxLength={1000} value={form.description} disabled={saving} onChange={(event) => change('description', event.target.value)} />
            </div>
            <div>
              <label htmlFor="hotel-room-cancel" className="block text-xs font-bold text-[#1C2928]">{t.cancellation}</label>
              <input id="hotel-room-cancel" className={FIELD} maxLength={500} value={form.cancellation} disabled={saving} onChange={(event) => change('cancellation', event.target.value)} />
            </div>
            {error && <p role="alert" className="rounded-xl border border-[#FECDD3] bg-[#FDECEF] px-4 py-3 text-xs font-semibold text-[#991B1B]">{error}</p>}
            {notice && <p role="status" className="rounded-xl bg-[#E8F0EA] px-4 py-3 text-xs font-semibold text-[#174B4A]">{notice}</p>}
            <div className="flex justify-end border-t border-[#EDF1EE] pt-4">
              <button type="submit" disabled={saving || pois.length === 0} className={BUTTON}>
                {saving ? t.saving : editingId !== null ? t.save : t.create}
              </button>
            </div>
          </form>
          {editingId !== null && <PaymentPolicyPanel serviceId={editingId} />}
        </div>
      </div>
    </section>
  );
}
