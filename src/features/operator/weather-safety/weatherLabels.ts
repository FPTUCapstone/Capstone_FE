/**
 * Shared Coastal Heritage Vietnamese labels for weather safety enums & sources.
 */

const SEVERITY_LABELS: Record<string, string> = {
  Extreme: 'Cực kỳ nghiêm trọng',
  Severe: 'Nghiêm trọng',
  Moderate: 'Trung bình',
  Minor: 'Nhẹ',
  Unknown: 'Không xác định',
};

const EVENT_TYPE_LABELS: Record<string, string> = {
  StormWarning: 'Cảnh báo bão',
  SevereTropicalStorm: 'Bão nhiệt đới mạnh',
  TropicalStorm: 'Bão nhiệt đới',
  TropicalDepression: 'Áp thấp nhiệt đới',
  Typhoon: 'Bão lớn',
  FlashFlood: 'Lũ quét & sạt lở',
  FloodAlert: 'Cảnh báo ngập lụt',
  Flood: 'Ngập lụt',
  HeavyRain: 'Mưa rất to',
  Rain: 'Mưa lớn',
  HighWind: 'Gió giật mạnh',
  StrongWind: 'Gió mạnh',
  Thunderstorm: 'Dông lốc',
  CustomInsight: 'Cảnh báo thời tiết cực đoan',
};

const DIRECTIVE_LABELS: Record<string, string> = {
  None: 'Không có chỉ thị bắt buộc',
  TravelProhibition: 'Lệnh hạn chế / Cấm di chuyển',
  Closure: 'Đóng cửa / Ngưng khai thác',
  Evacuation: 'Lệnh sơ tán khẩn cấp',
  MaritimeBan: 'Lệnh cấm tàu thuyền xuất bến',
  Advisory: 'Khuyến cáo theo dõi chặt chẽ',
};

export function weatherSeverityLabel(severity: string | null): string {
  if (!severity) return 'Chưa rõ';
  return SEVERITY_LABELS[severity] ?? severity;
}

export function weatherEventTypeLabel(eventType: string | null): string {
  if (!eventType) return 'Bản tin thời tiết';
  return EVENT_TYPE_LABELS[eventType] ?? eventType;
}

export function weatherDirectiveLabel(directive: string | null): string {
  if (!directive) return 'Không có chỉ thị bắt buộc';
  return DIRECTIVE_LABELS[directive] ?? directive;
}

export function formatWeatherSource(provider: string, providerEventId: string): string {
  const normalized = provider.trim().toLowerCase();
  const displayProvider =
    normalized === 'tomorrow.io' || normalized === 'tomorrowio'
      ? 'Đài khí tượng'
      : provider;
  return `${displayProvider} · ${providerEventId}`;
}

export function formatVietnamDateTime(isoString: string | null): string {
  if (!isoString) return 'Chưa xác định';
  return new Date(isoString).toLocaleString('vi-VN', {
    timeZone: 'Asia/Ho_Chi_Minh',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}
