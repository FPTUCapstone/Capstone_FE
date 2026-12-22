'use client';

import { useEffect, useState } from 'react';

import {
  deleteOpeningException,
  loadOpeningExceptions,
  saveOpeningException,
  UpdatePoiApiError,
} from '../services/update-poi-api';
import type { PoiOpeningException } from '../types/update-poi';

interface PoiOpeningExceptionsSectionProps {
  poiId: string;
  disabled: boolean;
}

export const OPENING_EXCEPTION_NOTE_MAX_LENGTH = 200;

const hm = (value: string | null) => (value ? value.slice(0, 5) : '');
const withSeconds = (value: string) => (value.length === 5 ? `${value}:00` : value);
const displayDate = (iso: string) => iso.split('-').reverse().join('/');

/** Today's date in Vietnam (UTC+7) as yyyy-MM-dd. */
function vietnamToday(now: Date = new Date()): string {
  return new Date(now.getTime() + 7 * 3_600_000).toISOString().slice(0, 10);
}

export function describeOpeningException(item: PoiOpeningException): string {
  const hours = item.isClosed ? 'Đóng cửa cả ngày' : `Mở ${hm(item.openTime)}–${hm(item.closeTime)}`;
  return item.note ? `${hours} · ${item.note}` : hours;
}

/**
 * Special days of a POI (UC-52 batch D): a date closed all day (Tết, maintenance) or open with its own hours. It
 * replaces that weekday's hours and break, for the planner and for travelers. Saved through its own endpoints, apart
 * from the main form.
 */
export function PoiOpeningExceptionsSection({ poiId, disabled }: PoiOpeningExceptionsSectionProps) {
  const [items, setItems] = useState<PoiOpeningException[] | null>(null);
  const [date, setDate] = useState('');
  const [isClosed, setIsClosed] = useState(true);
  const [openTime, setOpenTime] = useState('08:00');
  const [closeTime, setCloseTime] = useState('12:00');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ kind: 'success' | 'error'; text: string } | null>(null);
  const today = vietnamToday();

  useEffect(() => {
    const controller = new AbortController();
    loadOpeningExceptions(poiId, controller.signal)
      .then(setItems)
      .catch((caught: unknown) => {
        if (controller.signal.aborted) return;
        const apiError = caught instanceof UpdatePoiApiError ? caught : new UpdatePoiApiError('unconfirmed', 0);
        setItems([]);
        setMessage({ kind: 'error', text: apiError.message });
      });
    return () => controller.abort();
  }, [poiId]);

  const validationError = (): string | null => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return 'Chọn ngày.';
    if (date < today) return 'Chỉ thêm được ngày từ hôm nay trở đi.';
    if (!isClosed && !(openTime && closeTime && openTime < closeTime)) return 'Giờ mở cửa phải sớm hơn giờ đóng cửa.';
    if (note.trim().length > OPENING_EXCEPTION_NOTE_MAX_LENGTH) {
      return `Ghi chú tối đa ${OPENING_EXCEPTION_NOTE_MAX_LENGTH} ký tự.`;
    }
    return null;
  };

  const run = async (action: () => Promise<PoiOpeningException[]>, success: string) => {
    setBusy(true);
    setMessage(null);
    try {
      setItems(await action());
      setMessage({ kind: 'success', text: success });
      return true;
    } catch (caught) {
      const apiError = caught instanceof UpdatePoiApiError ? caught : new UpdatePoiApiError('unconfirmed', 0);
      setMessage({ kind: 'error', text: apiError.message });
      return false;
    } finally {
      setBusy(false);
    }
  };

  const save = async () => {
    if (busy || disabled) return;
    const problem = validationError();
    if (problem) {
      setMessage({ kind: 'error', text: problem });
      return;
    }
    const saved = await run(
      () => saveOpeningException(poiId, date, {
        isClosed,
        openTime: isClosed ? null : withSeconds(openTime),
        closeTime: isClosed ? null : withSeconds(closeTime),
        note: note.trim() || null,
      }),
      `Đã lưu ngày ${displayDate(date)}.`,
    );
    if (saved) {
      setDate('');
      setNote('');
    }
  };

  const remove = (item: PoiOpeningException) =>
    void run(() => deleteOpeningException(poiId, item.date), `Đã xóa ngày ${displayDate(item.date)}.`);

  const inputClass = 'mt-1 block w-full rounded-xl border border-[#DCE2DD] bg-white px-3 py-2 text-sm text-[#1C2928] outline-none focus:border-[#103B39] focus:ring-2 focus:ring-[#103B39]/15 disabled:bg-[#F7F5EF]';

  return (
    <section aria-labelledby="poi-opening-exceptions-heading" className="rounded-2xl border border-[#DCE2DD] bg-white p-6 shadow-xs">
      <div className="mb-4">
        <h2 id="poi-opening-exceptions-heading" className="text-base font-bold text-[#1C2928]">Lịch nghỉ đặc biệt</h2>
        <p className="mt-1 text-xs text-[#5B6E69]">
          Ngày địa điểm đóng cửa hoặc mở giờ khác thường lệ (Tết, bảo trì, sự kiện). Ngày này thay giờ mở cửa và giờ nghỉ
          trưa của thứ đó khi lập lịch và khi du khách xem địa điểm. Lưu riêng, không ảnh hưởng tới biểu mẫu chính.
        </p>
      </div>

      {items === null ? (
        <p className="text-xs text-[#5B6E69]" role="status">Đang tải lịch nghỉ đặc biệt...</p>
      ) : items.length === 0 ? (
        <p className="text-xs text-[#5B6E69]">Chưa có ngày nghỉ đặc biệt nào sắp tới.</p>
      ) : (
        <ul className="divide-y divide-[#F0F2EF] rounded-xl border border-[#ECEEEB]">
          {items.map((item) => (
            <li key={item.date} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-sm">
              <span>
                <span className="font-semibold text-[#1C2928]">{displayDate(item.date)}</span>
                <span className="ml-2 text-[#4A5D58]">{describeOpeningException(item)}</span>
              </span>
              <button
                type="button"
                onClick={() => remove(item)}
                disabled={disabled || busy}
                aria-label={`Xóa ngày ${displayDate(item.date)}`}
                className="rounded-lg px-2 py-1 text-xs font-semibold text-red-700 hover:bg-red-50 disabled:opacity-50"
              >
                Xóa
              </button>
            </li>
          ))}
        </ul>
      )}

      <fieldset className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2" disabled={disabled || busy}>
        <legend className="mb-1 text-xs font-semibold text-[#1C2928]">Thêm hoặc thay một ngày</legend>
        <label className="text-xs font-semibold text-[#1C2928]">
          Ngày
          <input type="date" min={today} value={date} onChange={(event) => setDate(event.target.value)} className={inputClass} />
        </label>
        <div className="text-xs font-semibold text-[#1C2928]">
          Trạng thái
          <div className="mt-2 flex gap-4 font-normal">
            <label className="flex items-center gap-1.5">
              <input type="radio" name="opening-exception-kind" checked={isClosed} onChange={() => setIsClosed(true)} />
              Đóng cửa cả ngày
            </label>
            <label className="flex items-center gap-1.5">
              <input type="radio" name="opening-exception-kind" checked={!isClosed} onChange={() => setIsClosed(false)} />
              Mở giờ riêng
            </label>
          </div>
        </div>
        {!isClosed ? (
          <>
            <label className="text-xs font-semibold text-[#1C2928]">
              Giờ mở
              <input type="time" value={openTime} onChange={(event) => setOpenTime(event.target.value)} className={inputClass} />
            </label>
            <label className="text-xs font-semibold text-[#1C2928]">
              Giờ đóng
              <input type="time" value={closeTime} onChange={(event) => setCloseTime(event.target.value)} className={inputClass} />
            </label>
          </>
        ) : null}
        <label className="text-xs font-semibold text-[#1C2928] sm:col-span-2">
          Ghi chú (không bắt buộc)
          <input
            type="text"
            value={note}
            maxLength={OPENING_EXCEPTION_NOTE_MAX_LENGTH + 50}
            placeholder="Ví dụ: Tết Nguyên đán"
            onChange={(event) => setNote(event.target.value)}
            className={inputClass}
          />
        </label>
      </fieldset>

      <div className="mt-4 flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={() => void save()}
          disabled={disabled || busy || !date}
          className="inline-flex min-h-10 items-center rounded-xl bg-[#103B39] px-4 py-2 text-xs font-bold text-white transition hover:bg-[#174B4A] disabled:opacity-50"
        >
          {busy ? 'Đang lưu...' : 'Lưu ngày nghỉ đặc biệt'}
        </button>
        {message ? (
          <p role={message.kind === 'error' ? 'alert' : 'status'} className={`text-xs font-semibold ${message.kind === 'error' ? 'text-red-700' : 'text-emerald-800'}`}>
            {message.text}
          </p>
        ) : null}
      </div>
    </section>
  );
}
