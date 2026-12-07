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
    expect(foldVietnamese('Hải sản')).toBe('hai san');
    expect(foldVietnamese('Ngắm hoàng hôn')).toBe('ngam hoang hon');
  });

  it('maps unified tags into all five semantic groups and falls back to other for unknown tags', () => {
    const sample: InterestOption[] = [
      { key: 'culture', source: 'Tag', label: 'Văn hóa' },
      { key: 'Ngắm hoàng hôn', source: 'Tag', label: 'Ngắm hoàng hôn' },
      { key: 'Hải sản', source: 'Tag', label: 'Hải sản' },
      { key: 'Chèo SUP', source: 'Tag', label: 'Chèo SUP' },
      { key: 'Cặp đôi', source: 'Tag', label: 'Cặp đôi' },
      { key: 'Khinh khí cầu', source: 'Tag', label: 'Khinh khí cầu' },
    ];

    expect(getInterestGroupId(sample[0], 'Văn hóa')).toBe('culture');
    expect(getInterestGroupId(sample[1], 'Ngắm hoàng hôn')).toBe('nature');
    expect(getInterestGroupId(sample[2], 'Hải sản')).toBe('culinary');
    expect(getInterestGroupId(sample[3], 'Chèo SUP')).toBe('activities');
    expect(getInterestGroupId(sample[4], 'Cặp đôi')).toBe('style');
    expect(getInterestGroupId(sample[5], 'Khinh khí cầu')).toBe('other');

    const grouped = groupInterestOptions(sample, (opt) => opt.label ?? opt.key);
    expect(grouped.map((section) => section.id)).toEqual([
      'culture',
      'nature',
      'culinary',
      'activities',
      'style',
      'other',
    ]);
  });

  it('matches diacritic-insensitive Vietnamese queries against both label and key', () => {
    const seafood: InterestOption = { key: 'Hải sản', source: 'Tag', label: 'Hải sản' };
    const coffee: InterestOption = { key: 'Cà phê', source: 'Tag', label: 'Cà phê' };
    const sunset: InterestOption = { key: 'Ngắm hoàng hôn', source: 'Tag', label: 'Ngắm hoàng hôn' };
    const culture: InterestOption = { key: 'culture', source: 'Tag', label: 'Văn hóa' };

    expect(matchesInterestQuery(seafood, 'Hải sản', 'hai san')).toBe(true);
    expect(matchesInterestQuery(coffee, 'Cà phê', 'ca phe')).toBe(true);
    expect(matchesInterestQuery(sunset, 'Ngắm hoàng hôn', 'hoang hon')).toBe(true);
    expect(matchesInterestQuery(culture, 'Văn hóa', 'van hoa')).toBe(true);
    expect(matchesInterestQuery(seafood, 'Hải sản', 'bảo tàng')).toBe(false);
  });
});
