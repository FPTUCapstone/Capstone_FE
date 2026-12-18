import { describe, expect, it } from 'vitest';

import { buildRefundTierNotice } from './refundTierNotice';

const departure = '2026-12-30T01:00:00Z';
const daysBefore = (days: number) => new Date(new Date(departure).getTime() - days * 24 * 60 * 60 * 1000);

describe('buildRefundTierNotice (BR-135 v3)', () => {
  it('shows the full schedule of tiers when departure is more than 14 days away', () => {
    const notice = buildRefundTierNotice(departure, daysBefore(20));
    expect(notice?.tone).toBe('info');
    expect(notice?.currentPercent).toBe(100);
    expect(notice?.lines).toHaveLength(3);
  });

  it('warns that only 50% is refundable between 10 and 14 days', () => {
    expect(buildRefundTierNotice(departure, daysBefore(12))?.currentPercent).toBe(50);
    expect(buildRefundTierNotice(departure, daysBefore(10))?.currentPercent).toBe(50);
  });

  it('warns that nothing is refundable under 10 days', () => {
    const notice = buildRefundTierNotice(departure, daysBefore(5));
    expect(notice?.tone).toBe('danger');
    expect(notice?.currentPercent).toBe(0);
  });

  it('returns null for an invalid date', () => {
    expect(buildRefundTierNotice('not-a-date')).toBeNull();
  });
});
