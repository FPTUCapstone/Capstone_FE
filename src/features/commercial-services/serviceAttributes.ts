/**
 * Vietnamese labels for the free-form `attributes` a provider sets on a commercial service.
 * Unknown keys still show (with a readable label) so new provider data is never hidden.
 */
export type ServiceAttributeValue = string | number | boolean | null;

export interface ServiceAttributeRow {
  key: string;
  label: string;
  value: string;
}

const LABELS: Record<string, string> = {
  lateFeePerHour: 'Phí trả trễ mỗi giờ (VND)',
  lateGraceMinutes: 'Thời gian miễn phí (phút)',
  lateFeeCap: 'Phí trả trễ tối đa mỗi đơn vị (VND)',
  hotelSecurityEnabled: 'Thu bảo đảm khi nhận phòng',
  transmission: 'Hộp số',
  seats: 'Số chỗ',
  luggageCapacity: 'Hành lý',
  licenseRequired: 'Giấy phép lái xe',
  fuelType: 'Nhiên liệu',
  helmetIncluded: 'Mũ bảo hiểm',
  cuisine: 'Ẩm thực',
  reservationType: 'Hình thức đặt',
  servingSize: 'Phục vụ',
};

const VALUE_LABELS: Record<string, Record<string, string>> = {
  transmission: { automatic: 'Tự động', manual: 'Số sàn', semiautomatic: 'Bán tự động' },
  fuelType: { gasoline: 'Xăng', petrol: 'Xăng', diesel: 'Dầu', electric: 'Điện', hybrid: 'Hybrid' },
};

const BOOLEAN_LABELS: Record<string, [yes: string, no: string]> = {
  licenseRequired: ['Cần GPLX hợp lệ', 'Không cần GPLX'],
  helmetIncluded: ['Có kèm', 'Không kèm'],
};

function humanizeKey(key: string): string {
  const words = key.replace(/[_-]+/g, ' ').replace(/([a-z0-9])([A-Z])/g, '$1 $2').trim().toLowerCase();
  return words ? words[0].toUpperCase() + words.slice(1) : key;
}

export function serviceAttributeLabel(key: string): string {
  return LABELS[key] ?? humanizeKey(key);
}

export function serviceAttributeValue(key: string, value: ServiceAttributeValue): string {
  if (value === null || value === '') return '—';
  if (typeof value === 'boolean') {
    const [yes, no] = BOOLEAN_LABELS[key] ?? ['Có', 'Không'];
    return value ? yes : no;
  }
  if (key === 'seats' && typeof value === 'number') return `${value} chỗ`;
  const text = String(value).trim();
  return VALUE_LABELS[key]?.[text.toLowerCase()] ?? text;
}

export function serviceAttributeRows(attributes: Record<string, ServiceAttributeValue> | null | undefined): ServiceAttributeRow[] {
  return Object.entries(attributes ?? {}).map(([key, value]) => ({
    key,
    label: serviceAttributeLabel(key),
    value: serviceAttributeValue(key, value),
  }));
}
