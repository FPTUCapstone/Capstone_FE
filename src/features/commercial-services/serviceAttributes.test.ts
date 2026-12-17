import { describe, expect, it } from 'vitest';

import { serviceAttributeRows, serviceAttributeValue } from './serviceAttributes';

describe('serviceAttributeRows', () => {
  it('shows the vehicle attributes from production in Vietnamese instead of raw keys', () => {
    expect(serviceAttributeRows({ transmission: 'Automatic', seats: 2, licenseRequired: true })).toEqual([
      { key: 'transmission', label: 'Hộp số', value: 'Tự động' },
      { key: 'seats', label: 'Số chỗ', value: '2 chỗ' },
      { key: 'licenseRequired', label: 'Giấy phép lái xe', value: 'Cần GPLX hợp lệ' },
    ]);
  });

  it('keeps unknown attributes visible with a readable label and the provider text', () => {
    expect(serviceAttributeRows({ engine_cc: '110cc', parkingNote: 'Gửi xe miễn phí' })).toEqual([
      { key: 'engine_cc', label: 'Engine cc', value: '110cc' },
      { key: 'parkingNote', label: 'Parking note', value: 'Gửi xe miễn phí' },
    ]);
  });

  it('handles empty values, manual gearboxes and free-text licence rules', () => {
    expect(serviceAttributeValue('transmission', 'manual')).toBe('Số sàn');
    expect(serviceAttributeValue('licenseRequired', false)).toBe('Không cần GPLX');
    expect(serviceAttributeValue('licenseRequired', 'A1')).toBe('A1');
    expect(serviceAttributeValue('luggageCapacity', null)).toBe('—');
    expect(serviceAttributeRows(null)).toEqual([]);
  });
});
