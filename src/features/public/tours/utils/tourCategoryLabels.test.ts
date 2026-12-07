import { describe, expect, it } from 'vitest';

import { getTourCategoryLabel } from './tourCategoryLabels';

describe('getTourCategoryLabel', () => {
  it('translates all 6 known categories to Vietnamese by code and English name', () => {
    expect(getTourCategoryLabel({ code: 'BEACH_ISLAND', name: 'Beach & Island' })).toBe('Biển & Đảo');
    expect(getTourCategoryLabel({ code: 'CITY_HIGHLIGHTS', name: 'City Highlights' })).toBe('Điểm nhấn thành phố');
    expect(getTourCategoryLabel({ code: 'CULTURE_HERITAGE', name: 'Culture & Heritage' })).toBe('Văn hóa & Di sản');
    expect(getTourCategoryLabel({ code: 'FAMILY_FUN', name: 'Family Fun' })).toBe('Gia đình & Giải trí');
    expect(getTourCategoryLabel({ code: 'FOOD_CULINARY', name: 'Food & Culinary' })).toBe('Ẩm thực');
    expect(getTourCategoryLabel({ code: 'NATURE_ADVENTURE', name: 'Nature & Adventure' })).toBe('Thiên nhiên & Khám phá');

    expect(getTourCategoryLabel('Beach & Island')).toBe('Biển & Đảo');
    expect(getTourCategoryLabel('CULTURE_HERITAGE')).toBe('Văn hóa & Di sản');
  });

  it('preserves English names when locale is en', () => {
    expect(getTourCategoryLabel({ code: 'BEACH_ISLAND', name: 'Beach & Island' }, 'en')).toBe('Beach & Island');
    expect(getTourCategoryLabel('Culture & Heritage', 'en')).toBe('Culture & Heritage');
  });

  it('falls back to original text for unknown or already-Vietnamese categories', () => {
    expect(getTourCategoryLabel({ code: 'CUSTOM', name: 'Wellness Retreat' })).toBe('Wellness Retreat');
    expect(getTourCategoryLabel('Di sản & Văn hóa')).toBe('Di sản & Văn hóa');
    expect(getTourCategoryLabel(null)).toBe('');
  });
});
