import type { FoodPreference, PreferredTransportMode, RiskTolerance, TravelPace } from '../travelPreferencesTypes';

/**
 * Vietnamese display labels for UC-09 option keys (D-W2). Keys stay in English across
 * Web, Mobile, and the backend. Labels are presentation only and are never sent
 * to the backend; unknown keys fall back to the key itself.
 */
export const transportLabels: Record<PreferredTransportMode, string> = {
  Walking: 'Đi bộ',
  Motorbike: 'Xe máy',
  Car: 'Ô tô / Taxi',
  PublicTransit: 'Phương tiện công cộng',
};

export const paceLabels: Record<TravelPace, string> = {
  Relaxed: 'Thư thả',
  Moderate: 'Vừa phải',
  Fast: 'Nhanh',
};

export const riskLabels: Record<RiskTolerance, string> = {
  Low: 'Thấp',
  Medium: 'Trung bình',
  High: 'Cao',
};

export const foodLabels: Record<FoodPreference, string> = {
  NoRestriction: 'Không kiêng',
  Vegetarian: 'Ăn chay',
  Vegan: 'Thuần chay',
  Halal: 'Halal',
  NoSeafood: 'Không hải sản',
};

/**
 * Fallback labels for the twelve legacy English interest keys. Dynamic catalogue labels come
 * from the API; unknown keys remain visible as returned.
 */
const interestLabels: Record<string, string> = {
  adventure: 'Mạo hiểm',
  architecture: 'Kiến trúc',
  beach: 'Biển',
  culinary: 'Ẩm thực',
  culture: 'Văn hóa',
  heritage: 'Di sản',
  history: 'Lịch sử',
  museum: 'Bảo tàng',
  nature: 'Thiên nhiên',
  photography: 'Chụp ảnh',
  relaxation: 'Nghỉ dưỡng',
  shopping: 'Mua sắm',
};

export function interestLabel(key: string): string {
  return interestLabels[key.toLowerCase()] ?? key;
}

export function optionLabel<K extends string>(labels: Record<K, string>, key: K): string {
  return labels[key] ?? key;
}
