import type { PoiSummary } from '../types/poi';

export interface PoiOpeningDisplay {
  label: string;
  detail: string | null;
  tone: 'open' | 'soon' | 'closed' | 'unknown';
  confidence: string | null;
}

function minutes(value: string | null | undefined): number | null {
  const match = /^(\d{2}):(\d{2})/.exec(value ?? '');
  if (!match || Number(match[1]) > 23 || Number(match[2]) > 59) return null;
  return Number(match[1]) * 60 + Number(match[2]);
}

function clock(value: string | null | undefined): string | null {
  return minutes(value) === null ? null : value!.slice(0, 5);
}

/** Opening times are supplied in Vietnam local time. The API owns the current open decision. */
export function getPoiOpeningDisplay(poi: PoiSummary, nowMs: number | null): PoiOpeningDisplay {
  const hours = poi.todayOpeningHours;
  const confidence = poi.isVerified === false ? 'Giờ chưa xác minh'
    : poi.hoursReliability === 'unknown' ? 'Giờ chưa xác minh' : null;
  if (!hours || (!hours.isClosed && (!clock(hours.openTime) || !clock(hours.closeTime)))) {
    return { label: 'Chưa rõ giờ mở cửa', detail: null, tone: 'unknown', confidence };
  }
  const open = clock(hours.openTime);
  const close = clock(hours.closeTime);
  const now = nowMs === null ? null : new Date(nowMs + 7 * 60 * 60 * 1000);
  const current = now ? now.getUTCHours() * 60 + now.getUTCMinutes() : null;
  const closing = minutes(hours.closeTime);
  const opening = minutes(hours.openTime);
  if (poi.isOpenNow && !hours.isClosed) {
    const remaining = current !== null && closing !== null ? closing - current : null;
    const soon = remaining !== null && remaining > 0 && remaining <= 30;
    return {
      label: soon ? 'Sắp đóng cửa' : 'Đang mở cửa',
      detail: close ? `Đóng lúc ${close}` : null,
      tone: soon ? 'soon' : 'open', confidence,
    };
  }
  const next = !hours.isClosed && current !== null && opening !== null && opening > current;
  return {
    label: 'Đã đóng cửa',
    detail: next && open ? `Mở lại lúc ${open}` : hours.isClosed ? 'Hôm nay nghỉ' : open && close ? `Hôm nay ${open}–${close}` : null,
    tone: 'closed', confidence,
  };
}
