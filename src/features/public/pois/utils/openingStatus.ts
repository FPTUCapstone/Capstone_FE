/** Opening hours as the POI detail API returns them (dayOfWeek 0 = Sunday, times "HH:mm:ss", Vietnam time). */
export interface OpeningHourLike {
  dayOfWeek: number;
  openTime: string | null;
  closeTime: string | null;
  isClosed: boolean;
}

const VIETNAM_OFFSET_MS = 7 * 60 * 60 * 1000;
const DAY_NAMES = ['Chủ nhật', 'Thứ hai', 'Thứ ba', 'Thứ tư', 'Thứ năm', 'Thứ sáu', 'Thứ bảy'];

function minutesOf(time: string): number | null {
  const match = /^(\d{1,2}):(\d{2})/.exec(time);
  if (!match) return null;
  return Number(match[1]) * 60 + Number(match[2]);
}

function label(time: string): string {
  return time.slice(0, 5);
}

function openInterval(item: OpeningHourLike | undefined): { open: number; close: number; openTime: string; closeTime: string } | null {
  if (!item || item.isClosed || !item.openTime || !item.closeTime) return null;
  const open = minutesOf(item.openTime);
  const close = minutesOf(item.closeTime);
  if (open === null || close === null || open >= close) return null;
  return { open, close, openTime: item.openTime, closeTime: item.closeTime };
}

/**
 * The next opening change, like map apps show it: "Đóng cửa lúc 22:30" while open, otherwise
 * "Mở cửa lúc 10:30", "… ngày mai" or "… Thứ hai". `isOpenNow` comes from the backend, which owns the
 * open/closed decision; this only adds the time. Returns null when nothing can be said (no hours, closed
 * all week, or hours that disagree with `isOpenNow`).
 */
export function describeNextOpeningChange(hours: OpeningHourLike[], isOpenNow: boolean, nowMs: number): string | null {
  const vietnamNow = new Date(nowMs + VIETNAM_OFFSET_MS);
  const today = vietnamNow.getUTCDay();
  const minutes = vietnamNow.getUTCHours() * 60 + vietnamNow.getUTCMinutes();
  const byDay = new Map(hours.map((item) => [item.dayOfWeek, item]));

  if (isOpenNow) {
    const interval = openInterval(byDay.get(today));
    return interval && interval.close > minutes ? `Đóng cửa lúc ${label(interval.closeTime)}` : null;
  }

  for (let offset = 0; offset <= 7; offset += 1) {
    const day = (today + offset) % 7;
    const interval = openInterval(byDay.get(day));
    if (!interval || (offset === 0 && interval.open <= minutes)) continue;
    const when = offset === 0 ? '' : offset === 1 ? ' ngày mai' : ` ${DAY_NAMES[day]}`;
    return `Mở cửa lúc ${label(interval.openTime)}${when}`;
  }
  return null;
}
