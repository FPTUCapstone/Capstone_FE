import { describe, expect, it } from 'vitest';
import { outcomeWindow } from '../utils/outcomeWindow';
import { testBooking } from './testBooking';

const stay = {
  ...testBooking, status: 'Confirmed' as const, serviceCategory: 'Hotel', useStage: 'Ready',
  noShowAvailableAtUtc: '2026-11-16T05:00:00Z',
  outcomeAvailableAtUtc: '2026-11-21T17:00:00Z',
  autoCompleteAtUtc: '2026-11-24T17:00:00Z',
};

describe('provider outcome windows', () => {
  it('opens no-show at the first checkout time without allowing manual completion of a stay record', () => {
    const noon = Date.parse(stay.noShowAvailableAtUtc);
    expect(outcomeWindow(stay, noon - 1).canReportNoShow).toBe(false);
    expect(outcomeWindow(stay, noon)).toMatchObject({ canReportNoShow: true, canComplete: false });
    expect(outcomeWindow(stay, Date.parse(stay.autoCompleteAtUtc))).toMatchObject({
      canReportNoShow: true, canComplete: false, expired: false,
    });
  });

  it('allows neither legacy action after receipt or for a restaurant record', () => {
    for (const record of [{ ...stay, useStage: 'Active' }, { ...stay, serviceCategory: 'Restaurant' }]) {
      expect(outcomeWindow(record, Date.parse(stay.outcomeAvailableAtUtc))).toMatchObject({
        showSection: false, canComplete: false, canReportNoShow: false,
      });
    }
  });

  it('opens legacy completion at the return boundary and closes both actions at the deadline', () => {
    const legacy = { ...stay, useStage: undefined };
    const midnight = Date.parse(stay.outcomeAvailableAtUtc);
    expect(outcomeWindow(legacy, midnight - 1).canComplete).toBe(false);
    expect(outcomeWindow(legacy, midnight).canComplete).toBe(true);
    expect(outcomeWindow(legacy, Date.parse(stay.autoCompleteAtUtc))).toMatchObject({
      expired: true, canComplete: false, canReportNoShow: false,
    });
  });
});
