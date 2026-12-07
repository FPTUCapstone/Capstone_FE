import { describe, expect, it } from 'vitest';

import {
  foldVietnamese,
  getInterestGroupId,
  groupInterestOptions,
  matchesInterestQuery,
} from '../resources/interestGroups';
import type { InterestOption } from '../travelPreferencesTypes';

describe('interestGroups', () => {
  it('folds Vietnamese diacritics and đ/Đ cleanly', () => {
    expect(foldVietnamese('  Đường phố ')).toBe('duong pho');
    expect(foldVietnamese('Ẩm thực')).toBe('am thuc');
    expect(foldVietnamese('Ngắm cảnh')).toBe('ngam canh');
  });

  it('maps general interest tags into three balanced semantic groups and falls back to other for unknown tags', () => {
    const sample: InterestOption[] = [
      { key: 'culture', source: 'Tag', label: 'Văn hóa' },
      { key: 'Ngắm cảnh', source: 'Tag', label: 'Ngắm cảnh' },
      { key: 'culinary', source: 'Tag', label: 'Ẩm thực' },
      { key: 'photography', source: 'Tag', label: 'Chụp ảnh' },
      { key: 'Khinh khí cầu', source: 'Tag', label: 'Khinh khí cầu' },
    ];

    expect(getInterestGroupId(sample[0], 'Văn hóa')).toBe('culture');
    expect(getInterestGroupId(sample[1], 'Ngắm cảnh')).toBe('nature');
    expect(getInterestGroupId(sample[2], 'Ẩm thực')).toBe('activities');
    expect(getInterestGroupId(sample[3], 'Chụp ảnh')).toBe('activities');
    expect(getInterestGroupId(sample[4], 'Khinh khí cầu')).toBe('other');

    const grouped = groupInterestOptions(sample, (opt) => opt.label ?? opt.key);
    expect(grouped.map((section) => section.id)).toEqual([
      'culture',
      'nature',
      'activities',
      'other',
    ]);
  });

  it('matches diacritic-insensitive Vietnamese queries against both label and key', () => {
    const culinary: InterestOption = { key: 'culinary', source: 'Tag', label: 'Ẩm thực' };
    const scenic: InterestOption = { key: 'Ngắm cảnh', source: 'Tag', label: 'Ngắm cảnh' };
    const culture: InterestOption = { key: 'culture', source: 'Tag', label: 'Văn hóa' };

    expect(matchesInterestQuery(culinary, 'Ẩm thực', 'am thuc')).toBe(true);
    expect(matchesInterestQuery(scenic, 'Ngắm cảnh', 'ngam canh')).toBe(true);
    expect(matchesInterestQuery(culture, 'Văn hóa', 'van hoa')).toBe(true);
    expect(matchesInterestQuery(culinary, 'Ẩm thực', 'bảo tàng')).toBe(false);
  });
});
