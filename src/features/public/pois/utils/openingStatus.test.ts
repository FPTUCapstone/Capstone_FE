import { describe, expect, it } from 'vitest';

import { describeNextOpeningChange, type OpeningHourLike } from './openingStatus';

const everyDay = (openTime: string, closeTime: string): OpeningHourLike[] =>
  [0, 1, 2, 3, 4, 5, 6].map((dayOfWeek) => ({ dayOfWeek, openTime, closeTime, isClosed: false }));

// 2026-12-12 is a Saturday. Vietnam time = UTC+7.
const vietnam = (iso: string) => Date.parse(`${iso}+07:00`);

describe('describeNextOpeningChange', () => {
  it('tells when an open place closes', () => {
    expect(describeNextOpeningChange(everyDay('10:30:00', '22:30:00'), true, vietnam('2026-12-12T19:00:00')))
      .toBe('Đóng cửa lúc 22:30');
  });

  it('tells when a place opens later today', () => {
    expect(describeNextOpeningChange(everyDay('10:30:00', '22:30:00'), false, vietnam('2026-12-12T08:15:00')))
      .toBe('Mở cửa lúc 10:30');
  });

  it('says tomorrow after closing time', () => {
    expect(describeNextOpeningChange(everyDay('10:30:00', '22:30:00'), false, vietnam('2026-12-12T23:10:00')))
      .toBe('Mở cửa lúc 10:30 ngày mai');
  });

  it('uses the Vietnam day, not the UTC day, just after midnight', () => {
    // 00:30 Sunday in Vietnam is still Saturday in UTC.
    const hours: OpeningHourLike[] = [{ dayOfWeek: 0, openTime: '08:00:00', closeTime: '17:00:00', isClosed: false }];
    expect(describeNextOpeningChange(hours, false, vietnam('2026-12-13T00:30:00'))).toBe('Mở cửa lúc 08:00');
  });

  it('skips closed days and names the weekday', () => {
    const hours: OpeningHourLike[] = [
      { dayOfWeek: 0, openTime: null, closeTime: null, isClosed: true },
      { dayOfWeek: 1, openTime: '07:00:00', closeTime: '17:30:00', isClosed: false },
      { dayOfWeek: 2, openTime: '07:00:00', closeTime: '17:30:00', isClosed: false },
    ];
    expect(describeNextOpeningChange(hours, false, vietnam('2026-12-12T18:00:00'))).toBe('Mở cửa lúc 07:00 Thứ hai');
  });

  it('says nothing without hours, when closed all week, or when hours disagree with the backend', () => {
    expect(describeNextOpeningChange([], false, vietnam('2026-12-12T12:00:00'))).toBeNull();
    expect(describeNextOpeningChange(
      [0, 1, 2, 3, 4, 5, 6].map((dayOfWeek) => ({ dayOfWeek, openTime: null, closeTime: null, isClosed: true })),
      false,
      vietnam('2026-12-12T12:00:00'),
    )).toBeNull();
    expect(describeNextOpeningChange(everyDay('10:30:00', '22:30:00'), true, vietnam('2026-12-12T23:00:00'))).toBeNull();
  });
});
