import { describe, expect, it } from 'vitest';

import { budgetErrorOf, MAX_BUDGET_VND } from '../types/schedulingTypes';

describe('budgetErrorOf (QA-09)', () => {
  it('accepts an empty budget and whole amounts up to the limit', () => {
    expect(budgetErrorOf('')).toBeNull();
    expect(budgetErrorOf(1)).toBeNull();
    expect(budgetErrorOf(500_000)).toBeNull();
    expect(budgetErrorOf(MAX_BUDGET_VND)).toBeNull();
  });

  it('rejects zero and negative amounts', () => {
    expect(budgetErrorOf(0)).toBe('Ngân sách dự kiến phải lớn hơn 0 VNĐ.');
    expect(budgetErrorOf(-1)).toBe('Ngân sách dự kiến phải lớn hơn 0 VNĐ.');
  });

  it('rejects amounts with decimals', () => {
    expect(budgetErrorOf(100.5)).toBe('Ngân sách dự kiến phải là số nguyên VNĐ.');
  });

  it('rejects amounts above the limit the server accepts', () => {
    expect(budgetErrorOf(MAX_BUDGET_VND + 1)).toBe('Ngân sách dự kiến tối đa 9.999.999.999 VNĐ.');
    expect(budgetErrorOf(9_999_999_999_999)).toBe('Ngân sách dự kiến tối đa 9.999.999.999 VNĐ.');
  });

  it('rejects values that are not numbers', () => {
    expect(budgetErrorOf(Number.NaN)).toBe('Ngân sách dự kiến phải lớn hơn 0 VNĐ.');
  });
});
