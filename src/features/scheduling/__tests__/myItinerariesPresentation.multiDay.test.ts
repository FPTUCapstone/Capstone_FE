import { describe, expect, it } from 'vitest';

import type { ItinerarySummaryDto } from '../services/schedulingApi';
import {
  classifyTripRowKind,
  filterTrips,
  formatTripDateSpan,
  tripRowIdentityKey,
} from '../utils/myItinerariesPresentation';

function row(overrides: Partial<ItinerarySummaryDto> = {}): ItinerarySummaryDto {
  return {
    itineraryId: 101,
    schedulingRequestId: 55,
    title: 'Đà Nẵng 4 ngày',
    version: 1,
    status: 'Active',
    validFrom: '2026-12-15T01:00:00+00:00',
    validTo: '2026-12-18T13:00:00+00:00',
    canManage: true,
    stopCount: 16,
    openNavigationSessionId: null,
    transportMode: 'Motorbike',
    previewStopNames: ['Bảo tàng Chăm', 'Cầu Rồng'],
    tripId: 7,
    dayNo: 1,
    dayCount: 4,
    ...overrides,
  };
}

describe('myItinerariesPresentation — UC-10 multi-day rows', () => {
  it('classifies full multi-day trip rows, single-day-of-trip rows (group member), and single-day itineraries', () => {
    expect(classifyTripRowKind(row())).toBe('full-multi-day');

    // Group member who can only open Day 2 of a 4-day trip: same calendar day for validFrom and validTo
    expect(
      classifyTripRowKind(
        row({
          canManage: false,
          dayNo: 2,
          dayCount: 4,
          validFrom: '2026-12-16T01:00:00+00:00',
          validTo: '2026-12-16T10:00:00+00:00',
          stopCount: 4,
        }),
      ),
    ).toBe('single-day-of-trip');

    // Single-day itinerary (no tripId)
    expect(
      classifyTripRowKind(
        row({
          tripId: null,
          dayNo: null,
          dayCount: null,
          validFrom: '2026-12-15T01:00:00+00:00',
          validTo: '2026-12-15T09:00:00+00:00',
        }),
      ),
    ).toBe('single-day');
  });

  it('formats multi-day date span in Vietnam calendar dates (dd/MM – dd/MM)', () => {
    expect(
      formatTripDateSpan('2026-12-15T01:00:00+00:00', '2026-12-18T13:00:00+00:00'),
    ).toBe('15/12 – 18/12');
    // Same Vietnam day returns single dd/MM
    expect(
      formatTripDateSpan('2026-12-15T01:00:00+00:00', '2026-12-15T10:00:00+00:00'),
    ).toBe('15/12');
    expect(formatTripDateSpan(null, null)).toBeNull();
  });

  it('builds stable deduplication keys per full trip vs individual itinerary row', () => {
    expect(tripRowIdentityKey(row({ tripId: 7, itineraryId: 101 }))).toBe('trip:7');
    expect(
      tripRowIdentityKey(
        row({
          tripId: 7,
          itineraryId: 102,
          dayNo: 2,
          dayCount: 4,
          validFrom: '2026-12-16T01:00:00+00:00',
          validTo: '2026-12-16T10:00:00+00:00',
        }),
      ),
    ).toBe('itinerary:102');
    expect(tripRowIdentityKey(row({ tripId: null, itineraryId: 50 }))).toBe('itinerary:50');
  });

  it('allows searching grouped trip rows by #tripId as well as #itineraryId and title', () => {
    const items = [
      row({ tripId: 77, itineraryId: 101, title: 'Đà Nẵng 4 ngày' }),
      row({ tripId: null, dayNo: null, dayCount: null, itineraryId: 202, title: 'Hội An 1 ngày' }),
    ];
    expect(filterTrips(items, 'all', '#77')).toHaveLength(1);
    expect(filterTrips(items, 'all', '#77')[0].tripId).toBe(77);
  });
});
