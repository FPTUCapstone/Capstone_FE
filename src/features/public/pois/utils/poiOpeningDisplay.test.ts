import { describe, expect, it } from 'vitest';
import type { PoiSummary } from '../types/poi';
import { getPoiOpeningDisplay } from './poiOpeningDisplay';

const base: PoiSummary = {
  id: 1, name: 'Test', categoryId: 1, categoryName: 'Museum',
  latitude: 16, longitude: 108, address: null, indoorOutdoor: 'Indoor',
  averageVisitDurationMinutes: 60, hasShelter: false, averageRating: null,
  reviewCount: 0, thumbnailUrl: null, distanceKm: null, isOpenNow: true,
  todayOpeningHours: { dayOfWeek: 4, openTime: '08:00:00', closeTime: '17:00:00', isClosed: false },
};
const at = (time: string) => Date.parse(`2026-12-17T${time}:00+07:00`);

describe('POI opening display', () => {
  it('shows closing soon in Vietnam time', () => {
    expect(getPoiOpeningDisplay(base, at('16:45'))).toMatchObject({
      label: 'Sắp đóng cửa', detail: 'Đóng lúc 17:00', tone: 'soon',
    });
  });
  it('shows reopening only when today has a later opening', () => {
    expect(getPoiOpeningDisplay({ ...base, isOpenNow: false }, at('07:00'))).toMatchObject({
      label: 'Đã đóng cửa', detail: 'Mở lại lúc 08:00',
    });
    expect(getPoiOpeningDisplay({ ...base, isOpenNow: false }, at('18:00')).detail).toBe('Hôm nay 08:00–17:00');
  });
  it('does not label missing hours as closed', () => {
    expect(getPoiOpeningDisplay({ ...base, todayOpeningHours: null }, at('12:00')).tone).toBe('unknown');
  });
});
