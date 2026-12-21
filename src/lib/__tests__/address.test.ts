import { describe, expect, it } from 'vitest';

import { withoutPostcode } from '../address';

describe('withoutPostcode', () => {
  it('drops a postal code of five or six digits', () => {
    expect(withoutPostcode('1 Bạch Đằng, Đà Nẵng, 550000, Việt Nam')).toBe('1 Bạch Đằng, Đà Nẵng, Việt Nam');
    expect(withoutPostcode('Đào Tấn, Đà Nẵng 50500')).toBe('Đào Tấn, Đà Nẵng');
    expect(withoutPostcode('Hải Châu, Đà Nẵng, 50000')).toBe('Hải Châu, Đà Nẵng');
  });

  it('keeps house numbers and addresses without a postal code', () => {
    expect(withoutPostcode('12345 Hoàng Sa, Đà Nẵng')).toBe('12345 Hoàng Sa, Đà Nẵng');
    expect(withoutPostcode('47 Ngô Thì Sĩ')).toBe('47 Ngô Thì Sĩ');
    expect(withoutPostcode('')).toBe('');
  });
});
