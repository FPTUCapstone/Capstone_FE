import { describe, expect, it } from 'vitest';
import {
  formatVndDigits,
  formatVndInputValue,
  normalizeVndInput,
  parseVndAmount,
  validateVndAmount,
} from './vndInput';

describe('vndInput', () => {
  describe('formatVndDigits', () => {
    it('formats digits with Vietnamese dot thousand separators and trims leading zeros', () => {
      expect(formatVndDigits('')).toBe('');
      expect(formatVndDigits('0')).toBe('0');
      expect(formatVndDigits('000')).toBe('0');
      expect(formatVndDigits('00650000')).toBe('650.000');
      expect(formatVndDigits('5800000')).toBe('5.800.000');
      expect(formatVndDigits('9999999999')).toBe('9.999.999.999');
    });
  });

  describe('formatVndInputValue', () => {
    it('formats numbers and valid numeric strings for display in inputs', () => {
      expect(formatVndInputValue(null)).toBe('');
      expect(formatVndInputValue(undefined)).toBe('');
      expect(formatVndInputValue('')).toBe('');
      expect(formatVndInputValue(0)).toBe('0');
      expect(formatVndInputValue(5800000)).toBe('5.800.000');
      expect(formatVndInputValue('1500000')).toBe('1.500.000');
      expect(formatVndInputValue('1,500,000')).toBe('1.500.000');
      expect(formatVndInputValue('1.500.000 ₫')).toBe('1.500.000');
    });

    it('preserves malformed strings so invalid input is not silently rewritten', () => {
      expect(formatVndInputValue('-500')).toBe('-500');
      expect(formatVndInputValue('1000000.5')).toBe('1000000.5');
    });
  });

  describe('normalizeVndInput', () => {
    it('auto-formats plain digits, grouped values, and pasted currency labels', () => {
      expect(normalizeVndInput('')).toBe('');
      expect(normalizeVndInput('   ')).toBe('');
      expect(normalizeVndInput('650000')).toBe('650.000');
      expect(normalizeVndInput('650.000')).toBe('650.000');
      expect(normalizeVndInput('1.500.000')).toBe('1.500.000');
      expect(normalizeVndInput('1,500,000')).toBe('1.500.000');
      expect(normalizeVndInput('1 500 000')).toBe('1.500.000');
      expect(normalizeVndInput('5.800.000 ₫')).toBe('5.800.000');
      expect(normalizeVndInput('5.800.000 VND')).toBe('5.800.000');
      expect(normalizeVndInput('5.800.000 VNĐ')).toBe('5.800.000');
      expect(normalizeVndInput('10000000000')).toBe('10.000.000.000');
    });

    it('reformats live edits against an already dot-formatted value', () => {
      expect(normalizeVndInput('5.800.0000', '5.800.000')).toBe('58.000.000');
      expect(normalizeVndInput('5.800.00', '5.800.000')).toBe('580.000');
      expect(normalizeVndInput('5.00.000', '5.800.000')).toBe('500.000');
      expect(normalizeVndInput('.800.000', '5.800.000')).toBe('800.000');
      expect(normalizeVndInput('5.', '5.800.000')).toBe('5');
      expect(normalizeVndInput('52.800.000', '5.800.000')).toBe('52.800.000');
    });

    it('does not silently turn negatives, decimals, or mixed separators into valid integers', () => {
      expect(normalizeVndInput('-1')).toBe('-1');
      expect(normalizeVndInput('-500.000')).toBe('-500.000');
      expect(normalizeVndInput('1000000.5')).toBe('1000000.5');
      expect(normalizeVndInput('1000000.5', '1.200.000')).toBe('1000000.5');
      expect(normalizeVndInput('1.50')).toBe('1.50');
      expect(normalizeVndInput('1.000,000')).toBe('1.000,000');
      expect(normalizeVndInput('abc')).toBe('abc');
      expect(normalizeVndInput('1e6')).toBe('1e6');
    });
  });

  describe('parseVndAmount', () => {
    it('parses valid integer VND inputs across common Vietnamese formats', () => {
      expect(parseVndAmount('')).toEqual({ kind: 'empty' });
      expect(parseVndAmount('   ')).toEqual({ kind: 'empty' });
      expect(parseVndAmount('0')).toEqual({ kind: 'valid', value: 0 });
      expect(parseVndAmount('650000')).toEqual({ kind: 'valid', value: 650000 });
      expect(parseVndAmount('650.000')).toEqual({ kind: 'valid', value: 650000 });
      expect(parseVndAmount('5.800.000')).toEqual({ kind: 'valid', value: 5800000 });
      expect(parseVndAmount('5,800,000')).toEqual({ kind: 'valid', value: 5800000 });
      expect(parseVndAmount('5 800 000')).toEqual({ kind: 'valid', value: 5800000 });
      expect(parseVndAmount('5.800.000 ₫')).toEqual({ kind: 'valid', value: 5800000 });
      expect(parseVndAmount('9.999.999.999')).toEqual({ kind: 'valid', value: 9_999_999_999 });
    });

    it('classifies negative, decimal, overflow, and invalid strings distinctly', () => {
      expect(parseVndAmount('-1')).toEqual({ kind: 'negative' });
      expect(parseVndAmount('-500.000')).toEqual({ kind: 'negative' });
      expect(parseVndAmount('1000000.5')).toEqual({ kind: 'decimal' });
      expect(parseVndAmount('1.50')).toEqual({ kind: 'decimal' });
      expect(parseVndAmount('100,5')).toEqual({ kind: 'decimal' });
      expect(parseVndAmount('1.000,000')).toEqual({ kind: 'invalid' });
      expect(parseVndAmount('abc')).toEqual({ kind: 'invalid' });
      expect(parseVndAmount('99999999999999999')).toEqual({ kind: 'too_large' });
    });
  });

  describe('validateVndAmount', () => {
    it('enforces required, min, max, and integer rules with clear Vietnamese messages', () => {
      expect(validateVndAmount('', { label: 'Tổng giá', required: true, min: 1, max: 9_999_999_999 }))
        .toEqual({ value: null, error: 'Vui lòng nhập tổng giá.' });

      expect(validateVndAmount('', { label: 'Tiền bảo đảm', required: false, min: 1, max: 999_999_999 }))
        .toEqual({ value: null, error: null });

      expect(validateVndAmount('0', { label: 'Tổng giá', required: true, min: 1, max: 9_999_999_999 }))
        .toEqual({ value: null, error: 'Tổng giá phải lớn hơn 0 VND.' });

      expect(validateVndAmount('0', { label: 'Giá tham khảo', required: true, min: 0, max: 999_999_999 }))
        .toEqual({ value: 0, error: null });

      expect(validateVndAmount('1500', { label: 'Tổng giá', required: true, min: 2000, max: 9_999_999_999 }))
        .toEqual({ value: null, error: 'Tổng giá tối thiểu là 2.000 VND.' });

      expect(validateVndAmount('-1', { label: 'Giá mỗi đêm', required: true, min: 1, max: 999_999_999 }))
        .toEqual({ value: null, error: 'Giá mỗi đêm không được là số âm.' });

      expect(validateVndAmount('1000000.5', { label: 'Tổng giá', required: true, min: 1, max: 9_999_999_999 }))
        .toEqual({ value: null, error: 'Tổng giá phải là số nguyên VND, không nhập phần thập phân.' });

      expect(validateVndAmount('1000000000', { label: 'Giá mỗi đêm', required: true, min: 1, max: 999_999_999 }))
        .toEqual({ value: null, error: 'Giá mỗi đêm tối đa là 999.999.999 VND.' });

      expect(validateVndAmount('99999999999999999', { label: 'Tổng giá', required: true, min: 1, max: 9_999_999_999 }))
        .toEqual({ value: null, error: 'Tổng giá tối đa là 9.999.999.999 VND.' });

      expect(validateVndAmount('5.800.000', { label: 'Giá mỗi đêm', required: true, min: 1, max: 999_999_999 }))
        .toEqual({ value: 5800000, error: null });
    });
  });
});
