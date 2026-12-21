import { describe, expect, it } from 'vitest';

import { findPedestrianZone, isZoneRestrictedAt, pedestrianZoneNotice } from './pedestrianZones';

// Production coordinates (20/12/2026) of the old-town POIs and of nearby places outside the core.
const oldTown = [
  ['Phố cổ Hội An (355)', 108.3282, 15.8774],
  ['Chùa Cầu (356)', 108.3277, 15.877],
  ['Hội quán Phúc Kiến (357)', 108.3283, 15.8788],
  ['Nhà cổ Tấn Ký (358)', 108.3278, 15.8775],
] as const;
const outside = [
  ['Làng gốm Thanh Hà (360)', 108.31, 15.886],
  ['Rừng dừa Bảy Mẫu (359)', 108.3585, 15.8653],
  ['Cầu Rồng Đà Nẵng (13)', 108.227693, 16.061104],
] as const;

/** A UTC instant for the given Vietnam (UTC+7) wall-clock time on 21/12/2026. */
const vietnamTime = (hours: number, minutes = 0) => new Date(Date.UTC(2026, 11, 21, hours - 7, minutes));

describe('findPedestrianZone', () => {
  it.each(oldTown)('finds the Hội An old-town core for %s', (_name, lng, lat) => {
    expect(findPedestrianZone(lng, lat)?.name).toBe('Phố cổ Hội An');
  });

  it.each(outside)('finds no zone for %s', (_name, lng, lat) => {
    expect(findPedestrianZone(lng, lat)).toBeNull();
  });
});

describe('isZoneRestrictedAt (Vietnam time, 9:00–11:00 and 15:00–21:30)', () => {
  const zone = findPedestrianZone(108.3277, 15.877)!;

  it.each([[9, 0], [10, 59], [15, 0], [21, 29]])('is restricted at %i:%i', (hours, minutes) => {
    expect(isZoneRestrictedAt(zone, vietnamTime(hours, minutes))).toBe(true);
  });

  it.each([[8, 59], [11, 0], [14, 59], [21, 30], [23, 0]])('is open to vehicles at %i:%i', (hours, minutes) => {
    expect(isZoneRestrictedAt(zone, vietnamTime(hours, minutes))).toBe(false);
  });
});

describe('pedestrianZoneNotice', () => {
  it('names the usual hours without claiming they are fixed, and suggests parking outside', () => {
    const zone = findPedestrianZone(108.3277, 15.877)!;

    expect(pedestrianZoneNotice(zone)).toBe(
      'Phố cổ Hội An hạn chế xe máy và ô tô theo khung giờ, thường 9:00–11:00 và 15:00–21:30. Nên gửi xe bên ngoài rồi đi bộ vào.',
    );
  });
});
