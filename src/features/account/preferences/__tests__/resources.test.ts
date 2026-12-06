import { describe, expect, it } from 'vitest';

import { foodLabels, interestLabel, paceLabels, riskLabels, transportLabels } from '../resources/labels';
import { preferenceErrorText, preferenceMessages } from '../resources/messages';
import {
  FOOD_PREFERENCES,
  PREFERENCE_ERROR_CODES,
  PREFERRED_TRANSPORT_MODES,
  RISK_TOLERANCES,
  TRAVEL_PACES,
} from '../travelPreferencesTypes';

describe('UC-09 labels', () => {
  it('has a label for every enumerated key', () => {
    for (const key of PREFERRED_TRANSPORT_MODES) expect(transportLabels[key]).toBeTruthy();
    for (const key of TRAVEL_PACES) expect(paceLabels[key]).toBeTruthy();
    for (const key of RISK_TOLERANCES) expect(riskLabels[key]).toBeTruthy();
    for (const key of FOOD_PREFERENCES) expect(foodLabels[key]).toBeTruthy();
  });

  it('labels known interests and falls back to the key for unknown ones', () => {
    expect(interestLabel('beach')).toBe('Biển');
    expect(interestLabel('culinary')).toBe('Ẩm thực');
    expect(interestLabel('unknown-key')).toBe('unknown-key');
  });
});

describe('UC-09 message catalog', () => {
  it('keeps the locked SRS §5.3 texts verbatim', () => {
    expect(preferenceMessages.locked).toEqual({
      MSG21: 'Đã lưu sở thích du lịch. TripMate sẽ cá nhân hóa gợi ý cho bạn!',
      MSG23: 'Bạn có thay đổi chưa lưu. Bạn có chắc muốn rời trang mà không lưu?',
      MSG125: 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại để tiếp tục.',
      MSG126: 'Bạn không có quyền sử dụng chức năng này.',
      MSG127:
        'TripMate tạm thời không thể xử lý yêu cầu của bạn. Vui lòng kiểm tra kết nối và thử lại.',
    });
  });

  it('has catalog text for every validation error code', () => {
    for (const code of Object.values(PREFERENCE_ERROR_CODES)) {
      expect(preferenceErrorText(code)).not.toBe(preferenceMessages.catalog.unknownField);
    }
  });

  it('maps forbidden to MSG126 and unknown codes to the fallback', () => {
    expect(preferenceErrorText(PREFERENCE_ERROR_CODES.forbidden)).toBe(preferenceMessages.locked.MSG126);
    expect(preferenceErrorText('SOMETHING.NEW')).toBe(preferenceMessages.catalog.unknownField);
    expect(preferenceErrorText(undefined)).toBe(preferenceMessages.catalog.unknownField);
  });
});
