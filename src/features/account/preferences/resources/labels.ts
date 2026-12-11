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
  NoRestriction: 'Không kiêng cữ',
  Vegetarian: 'Ăn chay',
  Vegan: 'Thuần chay',
  Halal: 'Halal',
  NoSeafood: 'Không hải sản',
};

export const paceDescriptions: Record<TravelPace, string> = {
  Relaxed: 'Thư thả: Ít điểm dừng mỗi ngày, nhiều thời gian nghỉ ngơi và tận hưởng.',
  Moderate: 'Vừa phải: Cân bằng hợp lý giữa tham quan điểm nổi bật và nghỉ ngơi.',
  Fast: 'Nhanh: Tối đa số điểm trải nghiệm trong ngày cho người thích khám phá nhiều.',
};

export const riskDescriptions: Record<RiskTolerance, string> = {
  Low: 'Thấp: Ưu tiên điểm đến quen thuộc, di chuyển dễ dàng và an toàn.',
  Medium: 'Trung bình: Sẵn sàng thử hoạt động mới có kiểm soát, phù hợp đa số lịch trình.',
  High: 'Cao: Ưu tiên trải nghiệm khám phá, trekking hoặc hoạt động mạo hiểm.',
};

export interface TravelPreferencePreset {
  id: string;
  label: string;
  interestCandidates: readonly string[];
  preferredTransportMode: PreferredTransportMode | null;
  travelPace: TravelPace | null;
  riskTolerance: RiskTolerance | null;
  foodPreferences: readonly FoodPreference[];
}

export const TRAVEL_PREFERENCE_PRESETS: readonly TravelPreferencePreset[] = [
  {
    id: 'chill',
    label: 'Nghỉ dưỡng & Ẩm thực',
    interestCandidates: ['beach', 'biển', 'relaxation', 'thư giãn', 'nghỉ dưỡng', 'culinary', 'ẩm thực'],
    preferredTransportMode: 'Car',
    travelPace: 'Relaxed',
    riskTolerance: 'Low',
    foodPreferences: ['NoRestriction'],
  },
  {
    id: 'culture',
    label: 'Văn hóa & Di sản',
    interestCandidates: ['heritage', 'di sản', 'culture', 'văn hóa', 'history', 'lịch sử', 'museum', 'bảo tàng'],
    preferredTransportMode: 'Walking',
    travelPace: 'Moderate',
    riskTolerance: 'Low',
    foodPreferences: [],
  },
  {
    id: 'active',
    label: 'Khám phá năng động',
    interestCandidates: ['nature', 'thiên nhiên', 'adventure', 'phiêu lưu', 'mạo hiểm', 'photography', 'chụp ảnh', 'ngắm cảnh'],
    preferredTransportMode: 'Motorbike',
    travelPace: 'Fast',
    riskTolerance: 'Medium',
    foodPreferences: [],
  },
];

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
