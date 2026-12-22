'use client';

import { LateFeeFields, feeFields, validateLateFeeFields } from './LateFeeFields';

import { useMemo, useState, type FormEvent } from 'react';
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
const FILTER_FIELD = 'mt-1 block w-full rounded-xl border border-[#BFC9C3] bg-white px-3 py-2 text-xs font-medium text-[#1C2928] focus:border-[#174B4A] focus:outline-none focus:ring-2 focus:ring-[#174B4A]/15';
const MONEY_FIELD = 'block w-full rounded-xl border border-[#BFC9C3] bg-white px-3.5 py-2.5 text-sm text-[#1C2928] placeholder:text-[#7C8E89] focus:border-[#174B4A] focus:outline-none focus:ring-2 focus:ring-[#174B4A]/10 disabled:opacity-60';
const BUTTON = 'inline-flex min-h-11 items-center justify-center rounded-xl bg-[#174B4A] px-5 py-2.5 text-sm font-bold text-white transition hover:bg-[#103B39] disabled:cursor-not-allowed disabled:opacity-60';

function normalizeSearchText(value: string): string {
  return value.trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd');
}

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
  const [selectedPoiId, setSelectedPoiId] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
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
        create: 'Tạo loại phòng', save: 'Lưu loại phòng', saving: 'Đang lưu…', edit: 'Chỉnh sửa', editing: 'Đang chỉnh sửa', newRoom: 'Thêm loại phòng mới',
        noPoi: 'Tài khoản chưa có cơ sở lưu trú liên kết. Vui lòng liên hệ TripMate để được liên kết cơ sở.',
        needName: 'Vui lòng nhập tên loại phòng.',
        needRooms: `Số phòng phải là số nguyên từ 1 đến ${MAX_ROOMS.toLocaleString('vi-VN')}.`, needBeds: 'Số giường phải là số nguyên từ 1 trở lên.',
        saveFail: 'Không thể lưu loại phòng. Vui lòng kiểm tra lại thông tin.', created: (n: string) => `Đã tạo loại phòng "${n}". Bạn có thể đặt chính sách thanh toán bên dưới.`,
        updated: (n: string) => `Đã cập nhật loại phòng "${n}".`,
      };

  const poiNameById = useMemo(() => {
    const map = new Map<number, string>();
    for (const poi of pois) map.set(poi.poiId, poi.name);
    for (const room of rooms) {
      if (room.poiId != null && room.poiName?.trim() && !map.has(room.poiId)) {
        map.set(room.poiId, room.poiName.trim());
      }
    }
    return map;
  }, [pois, rooms]);

  const facilityOptions = useMemo(() => {
    const counts = new Map<number, number>();
    for (const room of rooms) {
      if (room.poiId != null) counts.set(room.poiId, (counts.get(room.poiId) ?? 0) + 1);
    }
    const seen = new Set<number>();
    const options: Array<{ poiId: number; name: string; count: number }> = [];
    for (const poi of pois) {
      seen.add(poi.poiId);
      options.push({ poiId: poi.poiId, name: poi.name, count: counts.get(poi.poiId) ?? 0 });
    }
    for (const [poiId, count] of counts.entries()) {
      if (!seen.has(poiId)) {
        options.push({ poiId, name: poiNameById.get(poiId) ?? `Cơ sở #${poiId}`, count });
      }
    }
    return options;
  }, [pois, rooms, poiNameById]);

  const showFacilityFilter = facilityOptions.length > 1;
  const normalizedSearch = normalizeSearchText(searchQuery);
  const hasActiveFilter = selectedPoiId !== 'all' || normalizedSearch !== '';

  const filteredRooms = useMemo(() => {
    return rooms.filter((room) => {
      if (selectedPoiId !== 'all' && String(room.poiId ?? '') !== selectedPoiId) return false;
      if (!normalizedSearch) return true;
      const facilityName = room.poiName?.trim() || (room.poiId != null ? poiNameById.get(room.poiId) ?? '' : '');
      return normalizeSearchText(room.name).includes(normalizedSearch)
        || normalizeSearchText(facilityName).includes(normalizedSearch);
    });
  }, [rooms, selectedPoiId, normalizedSearch, poiNameById]);

  const editingRoom = useMemo(
    () => (editingId === null ? null : rooms.find((room) => room.id === editingId) ?? null),
    [rooms, editingId],
  );

  function resolveFacilityName(room: HotelRoom): string | null {
    return room.poiName?.trim() || (room.poiId != null ? poiNameById.get(room.poiId) ?? null : null);
  }

  function defaultCreatePoiId(): number | undefined {
    if (selectedPoiId !== 'all') {
      const matched = pois.find((poi) => String(poi.poiId) === selectedPoiId);
      if (matched) return matched.poiId;
    }
    return pois[0]?.poiId;
  }

  function selectFacilityFilter(nextPoiId: string) {
    setSelectedPoiId(nextPoiId);
    if (editingId === null && nextPoiId !== 'all' && pois.some((poi) => String(poi.poiId) === nextPoiId)) {
      setForm((current) => ({ ...current, poiId: nextPoiId }));
    }
  }

  function clearFilters() {
    setSelectedPoiId('all');
    setSearchQuery('');
  }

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
    setEditingId(null); setForm(blank(defaultCreatePoiId())); setSubmitted(false); setError(''); setNotice('');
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
      if (!isEdit) {
        if (selectedPoiId !== 'all' && saved.poiId != null && String(saved.poiId) !== selectedPoiId) {
          setSelectedPoiId(String(saved.poiId));
        }
        if (normalizedSearch) {
          const savedFacility = saved.poiName?.trim() || (saved.poiId != null ? poiNameById.get(saved.poiId) ?? '' : '');
          if (
            !normalizeSearchText(saved.name).includes(normalizedSearch)
            && !normalizeSearchText(savedFacility).includes(normalizedSearch)
          ) {
            setSearchQuery('');
          }
        }
      }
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
        <div className="flex flex-wrap items-baseline gap-2">
          <h2 id="hotel-rooms-title" className="text-lg font-extrabold text-[#1C2928]">{t.title}</h2>
          <span className="text-xs font-semibold text-[#5B6E69]">({rooms.length} loại phòng)</span>
        </div>
        {editingId !== null && (
          <button
            type="button"
            onClick={startCreate}
            className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-[#BFC9C3] bg-white px-3.5 py-2 text-xs font-bold text-[#1C2928] transition hover:border-[#174B4A] hover:text-[#174B4A]"
          >
            <span className="material-symbols-outlined text-[16px]" aria-hidden="true">add</span>
            <span>{t.newRoom}</span>
          </button>
        )}
      </div>
      <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-5">
        <div className="space-y-3 lg:col-span-2">
          {(showFacilityFilter || rooms.length > 0) && (
            <div className="space-y-2.5 rounded-2xl border border-[#DCE2DD] bg-[#FBF9F4] p-3.5">
              {showFacilityFilter && (
                <div>
                  <label htmlFor="hotel-room-filter-poi" className="block text-[11px] font-bold uppercase tracking-wide text-[#5B6E69]">
                    Lọc theo cơ sở lưu trú
                  </label>
                  <select
                    id="hotel-room-filter-poi"
                    className={FILTER_FIELD}
                    value={selectedPoiId}
                    onChange={(event) => selectFacilityFilter(event.target.value)}
                  >
                    <option value="all">Tất cả cơ sở ({rooms.length})</option>
                    {facilityOptions.map((option) => (
                      <option key={option.poiId} value={String(option.poiId)}>
                        {option.name} ({option.count})
                      </option>
                    ))}
                  </select>
                </div>
              )}
              {rooms.length > 0 && (
                <div>
                  <label htmlFor="hotel-room-search" className="sr-only">Tìm kiếm loại phòng</label>
                  <div className="relative">
                    <span
                      className="material-symbols-outlined pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[17px] text-[#5B6E69]"
                      aria-hidden="true"
                    >
                      search
                    </span>
                    <input
                      id="hotel-room-search"
                      type="search"
                      value={searchQuery}
                      onChange={(event) => setSearchQuery(event.target.value)}
                      placeholder={showFacilityFilter ? 'Tìm theo tên loại phòng hoặc cơ sở…' : 'Tìm theo tên loại phòng…'}
                      className="block w-full rounded-xl border border-[#BFC9C3] bg-white py-2 pl-9 pr-3 text-xs font-medium text-[#1C2928] placeholder:text-[#7C8E89] focus:border-[#174B4A] focus:outline-none focus:ring-2 focus:ring-[#174B4A]/15"
                    />
                  </div>
                </div>
              )}
              {hasActiveFilter && (
                <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5 text-[11px]">
                  <span className="font-semibold text-[#5B6E69]">
                    Đang hiển thị {filteredRooms.length} / {rooms.length} loại phòng
                  </span>
                  <button
                    type="button"
                    onClick={clearFilters}
                    className="font-bold text-[#174B4A] hover:underline"
                  >
                    Xóa bộ lọc
                  </button>
                </div>
              )}
            </div>
          )}

          {rooms.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[#BFC9C3] bg-white p-6 text-center">
              <h3 className="text-sm font-bold text-[#1C2928]">{t.empty}</h3>
              <p className="mt-1 text-xs text-[#5B6E69]">{t.emptyHint}</p>
            </div>
          ) : filteredRooms.length === 0 ? (
            <div className="space-y-3 rounded-2xl border border-dashed border-[#BFC9C3] bg-white p-6 text-center">
              <h3 className="text-sm font-bold text-[#1C2928]">
                {selectedPoiId !== 'all' && !normalizedSearch
                  ? 'Cơ sở này chưa có loại phòng nào'
                  : 'Không tìm thấy loại phòng phù hợp'}
              </h3>
              <p className="text-xs text-[#5B6E69]">
                {selectedPoiId !== 'all' && !normalizedSearch
                  ? 'Bạn có thể tạo loại phòng mới ở biểu mẫu bên cạnh hoặc chuyển sang xem toàn bộ cơ sở.'
                  : 'Thử từ khóa khác hoặc bỏ bộ lọc để xem toàn bộ danh sách loại phòng.'}
              </p>
              <div className="flex flex-wrap justify-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={clearFilters}
                  className="inline-flex min-h-9 cursor-pointer items-center justify-center rounded-xl border border-[#BFC9C3] bg-white px-3.5 py-1.5 text-xs font-bold text-[#174B4A] transition hover:border-[#174B4A] hover:bg-[#E8F0EA] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#174B4A]/30"
                >
                  {selectedPoiId !== 'all' ? 'Xem tất cả cơ sở' : 'Xóa từ khóa tìm kiếm'}
                </button>
                {editingId !== null && selectedPoiId !== 'all' && (
                  <button
                    type="button"
                    onClick={startCreate}
                    className="inline-flex min-h-9 cursor-pointer items-center justify-center rounded-xl bg-[#174B4A] px-3.5 py-1.5 text-xs font-bold text-white transition hover:bg-[#103B39] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#174B4A]/30"
                  >
                    Tạo phòng cho cơ sở này
                  </button>
                )}
              </div>
            </div>
          ) : (
            <ul aria-label={t.list} className="space-y-3 lg:max-h-[760px] lg:overflow-y-auto lg:pr-1">
              {filteredRooms.map((room) => {
                const isEditing = editingId === room.id;
                const facilityName = resolveFacilityName(room);
                return (
                  <li
                    key={room.id}
                    className={`rounded-2xl border p-4 transition ${
                      isEditing
                        ? 'border-[#174B4A] bg-[#F4FAF7] ring-2 ring-[#174B4A]/15'
                        : 'border-[#DCE2DD] bg-white hover:border-[#BFC9C3]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-extrabold text-[#1C2928]" title={room.name}>
                          {room.name}
                        </p>
                        {facilityName && (
                          <p
                            className="mt-1.5 inline-flex max-w-full items-center gap-1 rounded-lg border border-[#DCE2DD] bg-[#FBF9F4] px-2 py-0.5 text-[11px] font-semibold text-[#174B4A]"
                            title={facilityName}
                          >
                            <span className="material-symbols-outlined shrink-0 text-[13px]" aria-hidden="true">
                              hotel
                            </span>
                            <span className="truncate">{facilityName}</span>
                          </p>
                        )}
                      </div>
                      <span
                        className={`shrink-0 rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${
                          room.availabilityStatus === 'Available'
                            ? 'border-[#A7F3D0] bg-[#E6F7F0] text-[#065F46]'
                            : 'border-[#CBD5E1] bg-[#F1F5F9] text-[#475569]'
                        }`}
                      >
                        {room.availabilityStatus === 'Available' ? t.on : t.off}
                      </span>
                    </div>
                    <div className="mt-2.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs">
                      <span className="font-bold text-[#174B4A]">
                        {formatVnd(room.priceAmount)} {t.perNight}
                      </span>
                      <span className="text-[#5B6E69]">· {room.capacity ?? 0} {t.roomsUnit}</span>
                    </div>
                    <button
                      type="button"
                      aria-label={`${t.edit} ${room.name}`}
                      onClick={() => startEdit(room)}
                      className={`mt-3 inline-flex min-h-9 items-center justify-center rounded-lg border px-3 py-1.5 text-xs font-bold transition ${
                        isEditing
                          ? 'border-[#174B4A] bg-[#174B4A] text-white'
                          : 'border-[#BFC9C3] bg-white text-[#174B4A] hover:border-[#174B4A] hover:bg-[#E8F0EA]'
                      }`}
                    >
                      {isEditing ? t.editing : t.edit}
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
        <div className="space-y-5 lg:col-span-3">
          <form aria-label={t.formName} noValidate onSubmit={(event) => void submit(event)} className="space-y-4 rounded-2xl border border-[#DCE2DD] bg-white p-5 shadow-xs sm:p-6">
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#EDF1EE] pb-3.5">
              <div className="min-w-0">
                <h3 className="text-base font-extrabold text-[#1C2928]">
                  {editingRoom ? 'Chỉnh sửa loại phòng' : 'Tạo loại phòng mới'}
                </h3>
                {editingRoom ? (
                  <p className="mt-1 text-xs text-[#5B6E69]">
                    <span className="font-semibold text-[#1C2928]">{editingRoom.name}</span>
                    {resolveFacilityName(editingRoom) ? ` · ${resolveFacilityName(editingRoom)}` : ''}
                  </p>
                ) : (
                  <p className="mt-1 text-xs text-[#5B6E69]">
                    Loại phòng dùng để lập báo giá khi du khách gửi yêu cầu lưu trú.
                  </p>
                )}
              </div>
              {editingRoom && (
                <a
                  href={`#payment-policy-${editingRoom.id}`}
                  className="inline-flex shrink-0 items-center gap-1 rounded-xl border border-[#C2D6CC] bg-[#E8F0EA] px-3 py-1.5 text-[11px] font-bold text-[#174B4A] transition hover:bg-[#DAE8DF]"
                >
                  <span className="material-symbols-outlined text-[15px]" aria-hidden="true">payments</span>
                  <span>Chính sách thanh toán</span>
                </a>
              )}
            </div>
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
          {editingId !== null ? (
            <PaymentPolicyPanel serviceId={editingId} />
          ) : (
            <section className="rounded-2xl border border-dashed border-[#C2D6CC] bg-[#FBF9F4] p-5">
              <div className="flex items-start gap-3">
                <span className="material-symbols-outlined mt-0.5 shrink-0 text-[20px] text-[#174B4A]" aria-hidden="true">
                  payments
                </span>
                <div>
                  <h3 className="text-sm font-extrabold text-[#1C2928]">Thanh toán cho từng loại phòng</h3>
                  <p className="mt-1 text-xs leading-relaxed text-[#5B6E69]">
                    Chính sách thanh toán (Thanh toán tại chỗ hoặc Thanh toán trước toàn bộ qua payOS) sẽ hiển thị ở đây sau khi bạn tạo loại phòng mới hoặc bấm Chỉnh sửa một loại phòng ở danh sách bên trái.
                  </p>
                </div>
              </div>
            </section>
          )}
        </div>
      </div>
    </section>
  );
}
