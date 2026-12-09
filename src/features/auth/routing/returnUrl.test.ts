import { describe, expect, it } from 'vitest';

import { sanitizeReturnUrl, withReturnUrl } from './returnUrl';

describe('TM-245 sanitizeReturnUrl', () => {
  it('keeps an in-app path with its query', () => {
    expect(sanitizeReturnUrl('/tours/5/book?scheduleId=9')).toBe('/tours/5/book?scheduleId=9');
  });

  it.each([
    ['https://evil.example/tours'],
    ['//evil.example/tours'],
    ['/\\evil.example'],
    ['tours/5'],
    ['/tours\u0000/5'],
    [''],
    ['   '],
  ])('drops %j', (value) => {
    expect(sanitizeReturnUrl(value)).toBeNull();
  });

  it('drops missing values', () => {
    expect(sanitizeReturnUrl(undefined)).toBeNull();
    expect(sanitizeReturnUrl(null)).toBeNull();
  });
});

describe('TM-245 withReturnUrl', () => {
  it('appends returnUrl to a bare path', () => {
    expect(withReturnUrl('/register', '/tours/5/book?scheduleId=9')).toBe(
      '/register?returnUrl=%2Ftours%2F5%2Fbook%3FscheduleId%3D9',
    );
  });

  it('appends returnUrl to a path that already has a query', () => {
    expect(withReturnUrl('/verify-account?email=a%40b.c', '/tours/5/book')).toBe(
      '/verify-account?email=a%40b.c&returnUrl=%2Ftours%2F5%2Fbook',
    );
  });

  it('leaves the path unchanged without a safe returnUrl', () => {
    expect(withReturnUrl('/sign-in', null)).toBe('/sign-in');
    expect(withReturnUrl('/sign-in', 'https://evil.example')).toBe('/sign-in');
  });
});
