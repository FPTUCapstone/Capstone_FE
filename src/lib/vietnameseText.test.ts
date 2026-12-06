import { describe, expect, it } from 'vitest';
import { errorText, vietnameseText } from './vietnameseText';

describe('vietnameseText', () => {
  it('keeps server text that is already Vietnamese', () => {
    expect(vietnameseText('Không tìm thấy lịch trình.')).toBe('Không tìm thấy lịch trình.');
    expect(vietnameseText('Không tìm thấy.'.normalize('NFD'))).toBe('Không tìm thấy.'.normalize('NFD'));
  });

  it('drops English or non-string server text', () => {
    expect(vietnameseText('One or more validation errors occurred.')).toBeUndefined();
    expect(vietnameseText('')).toBeUndefined();
    expect(vietnameseText(undefined)).toBeUndefined();
    expect(vietnameseText(42)).toBeUndefined();
  });
});

describe('errorText', () => {
  it('keeps a Vietnamese error message and replaces raw browser errors', () => {
    expect(errorText(new Error('Không thể tải dữ liệu.'), 'Thử lại.')).toBe('Không thể tải dữ liệu.');
    expect(errorText(new TypeError('Failed to fetch'), 'Thử lại.')).toBe('Thử lại.');
    expect(errorText('Failed to fetch', 'Thử lại.')).toBe('Thử lại.');
  });
});
