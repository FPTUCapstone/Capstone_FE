export interface TourCategoryLabelInput {
  code?: string | null;
  name?: string | null;
}

const VI_LABELS_BY_CODE: Record<string, string> = {
  BEACH_ISLAND: 'Biển & Đảo',
  CITY_HIGHLIGHTS: 'Điểm nhấn thành phố',
  CULTURE_HERITAGE: 'Văn hóa & Di sản',
  FAMILY_FUN: 'Gia đình & Giải trí',
  FOOD_CULINARY: 'Ẩm thực',
  NATURE_ADVENTURE: 'Thiên nhiên & Khám phá',
};

const VI_LABELS_BY_NAME: Record<string, string> = {
  'beach & island': 'Biển & Đảo',
  'city highlights': 'Điểm nhấn thành phố',
  'culture & heritage': 'Văn hóa & Di sản',
  'family fun': 'Gia đình & Giải trí',
  'food & culinary': 'Ẩm thực',
  'nature & adventure': 'Thiên nhiên & Khám phá',
};

/**
 * Translates known English tour category codes/names to Vietnamese at display time
 * while preserving English DB values (`catalog.TourCategories`) and unknown categories.
 */
export function getTourCategoryLabel(
  category: TourCategoryLabelInput | string | null | undefined,
  locale: 'vi' | 'en' = 'vi',
): string {
  if (!category) return '';

  const code = typeof category === 'string' ? category.trim() : (category.code ?? '').trim();
  const name = typeof category === 'string' ? category.trim() : (category.name ?? '').trim();

  if (locale === 'en') {
    return name || code;
  }

  if (code) {
    const byCode = VI_LABELS_BY_CODE[code.toUpperCase()];
    if (byCode) return byCode;
  }

  if (name) {
    const byName = VI_LABELS_BY_NAME[name.toLowerCase()];
    if (byName) return byName;
  }

  return name || code;
}
