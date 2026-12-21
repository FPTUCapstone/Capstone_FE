import { describe, expect, it } from 'vitest';

import {
  CANCELLATION_RULE_LINES,
  cancellationRuleFor,
  isRequestableStart,
  responseDeadlineFor,
} from './serviceTerms';

// 08:00 on 22/12/2026 in Vietnam.
const NOW = Date.parse('2026-12-22T01:00:00Z');

describe('TM-253 service terms rules (shared with the Backend)', () => {
  it('answers half an hour before a same-day start and within 24 hours otherwise', () => {
    expect(responseDeadlineFor('2026-12-22T05:00:00Z', NOW).toISOString()).toBe('2026-12-22T04:30:00.000Z');
    expect(responseDeadlineFor('2026-12-29T12:00:00Z', NOW).toISOString()).toBe('2026-12-23T01:00:00.000Z');
  });

  it('only lets a traveler request a start at least one hour away', () => {
    expect(isRequestableStart('2026-12-22T01:59:00Z', NOW)).toBe(false);
    expect(isRequestableStart('2026-12-22T02:00:00Z', NOW)).toBe(true);
  });

  it('applies the refund tiers to prepaid services and free cancellation to pay-at-venue ones', () => {
    expect(cancellationRuleFor('Full')).toBe('Tiered48h24h');
    expect(cancellationRuleFor('Deposit')).toBe('Tiered48h24h');
    expect(cancellationRuleFor('PayAtVenue')).toBe('FreeBeforeStart');
    expect(cancellationRuleFor(undefined)).toBe('FreeBeforeStart');
    expect(CANCELLATION_RULE_LINES.Tiered48h24h.join(' ')).toMatch(/48 giờ.*100%.*24.*50%.*không hoàn/);
    expect(CANCELLATION_RULE_LINES.FreeBeforeStart.join(' ')).toMatch(/miễn phí/i);
  });
});
