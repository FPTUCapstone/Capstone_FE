import { describe, expect, it } from 'vitest';
import { buildPoiHoursBadge } from '../components/PlacePickerDialog';
import type { SelectablePoi } from '../services/placeSearchApi';

const bridge: SelectablePoi = {
  id: 1,
  name: 'Cầu Rồng',
  categoryName: 'Culture',
  address: null,
  latitude: 16.06,
  longitude: 108.23,
  todayOpenTime: '05:00:00',
  todayCloseTime: '23:00:00',
  isClosedToday: false,
};

describe('buildPoiHoursBadge (UC-52 batch C)', () => {
  it('marks estimated hours in the picker', () => {
    expect(buildPoiHoursBadge({ ...bridge, openingHoursStatus: 'Estimated' }, '08:00', '17:00')?.label)
      .toBe('05:00–23:00 (ước tính)');
  });

  it('keeps published hours unchanged', () => {
    expect(buildPoiHoursBadge(bridge, '08:00', '17:00')?.label).toBe('05:00–23:00');
  });
});
