import { describe, expect, it } from 'vitest';

import {
  formatTripDateSpanFromStart,
  isValidItineraryDetailDto,
  isValidTripResponseDto,
  validateTripDayWindow,
  type TripResponseDto,
} from '../types/schedulingTypes';

function validTrip(overrides: Partial<TripResponseDto> = {}): TripResponseDto {
  return {
    tripId: 7,
    title: 'Đà Nẵng 3 ngày',
    startDate: '2026-12-21',
    dayCount: 3,
    timeZoneId: 'Asia/Ho_Chi_Minh',
    budgetVnd: 2_000_000,
    lodging: { poiId: 3801, name: 'Khách sạn Biển Xanh' },
    days: [
      {
        dayNo: 1,
        date: '2026-12-21',
        itineraryId: 101,
        schedulingRequestId: 201,
        status: 'Draft',
        validFrom: '2026-12-21T01:00:00+00:00',
        validTo: '2026-12-21T12:10:00+00:00',
        lateMinutes: 10,
        totalEstimatedCost: 150_000,
        stopCount: 5,
      },
      {
        dayNo: 2,
        date: '2026-12-22',
        itineraryId: 102,
        schedulingRequestId: 202,
        status: 'Draft',
        validFrom: '2026-12-22T02:00:00+00:00',
        validTo: '2026-12-22T11:00:00+00:00',
        lateMinutes: 0,
        totalEstimatedCost: 200_000,
        stopCount: 4,
      },
      {
        dayNo: 3,
        date: '2026-12-23',
        itineraryId: 103,
        schedulingRequestId: 203,
        status: 'Draft',
        validFrom: '2026-12-23T01:00:00+00:00',
        validTo: '2026-12-23T11:00:00+00:00',
        lateMinutes: 0,
        totalEstimatedCost: 100_000,
        stopCount: 3,
      },
    ],
    unplacedPlaces: [{ poiId: 40, name: 'Bà Nà Hills' }],
    ...overrides,
  };
}

function minimalDetail(overrides: Record<string, unknown> = {}) {
  return {
    itineraryId: 101,
    schedulingRequestId: 201,
    title: 'Ngày 1',
    version: 1,
    status: 'Draft',
    validFrom: '2026-12-21T01:00:00+00:00',
    validTo: '2026-12-21T12:00:00+00:00',
    canManage: true,
    totalEstimatedCost: 150_000,
    totalDurationMinutes: 480,
    items: [],
    ...overrides,
  };
}

describe('UC-10 multi-day trip types & validators', () => {
  describe('isValidTripResponseDto', () => {
    it('accepts a valid 3-day trip with lodging and unplaced places', () => {
      expect(isValidTripResponseDto(validTrip())).toBe(true);
    });

    it('accepts null title, null budgetVnd, null lodging, and empty unplacedPlaces', () => {
      expect(
        isValidTripResponseDto(
          validTrip({
            title: null,
            budgetVnd: null,
            lodging: null,
            unplacedPlaces: [],
          }),
        ),
      ).toBe(true);
    });

    it('rejects missing required fields, dayCount out of 2..4, negative lateMinutes, or malformed unplacedPlaces', () => {
      expect(isValidTripResponseDto(null)).toBe(false);
      expect(isValidTripResponseDto({ ...validTrip(), tripId: 0 })).toBe(false);
      expect(isValidTripResponseDto({ ...validTrip(), dayCount: 1 })).toBe(false);
      expect(isValidTripResponseDto({ ...validTrip(), dayCount: 5 })).toBe(false);
      expect(isValidTripResponseDto({ ...validTrip(), startDate: '21/12/2026' })).toBe(false);
      expect(
        isValidTripResponseDto({
          ...validTrip(),
          days: [{ ...validTrip().days[0], lateMinutes: -1 }],
        }),
      ).toBe(false);
      expect(
        isValidTripResponseDto({
          ...validTrip(),
          unplacedPlaces: [{ poiId: 'bad', name: 'X' }] as unknown as TripResponseDto['unplacedPlaces'],
        }),
      ).toBe(false);
    });
  });

  describe('isValidItineraryDetailDto with trip fields', () => {
    it('accepts legacy single-day details without trip fields and multi-day details with valid positive integers', () => {
      expect(isValidItineraryDetailDto(minimalDetail())).toBe(true);
      expect(
        isValidItineraryDetailDto(minimalDetail({ tripId: null, dayNo: null, dayCount: null })),
      ).toBe(true);
      expect(
        isValidItineraryDetailDto(minimalDetail({ tripId: 7, dayNo: 2, dayCount: 4 })),
      ).toBe(true);
    });

    it('rejects non-positive or non-integer tripId, dayNo, or dayCount', () => {
      expect(isValidItineraryDetailDto(minimalDetail({ tripId: 0 }))).toBe(false);
      expect(isValidItineraryDetailDto(minimalDetail({ dayNo: -1 }))).toBe(false);
      expect(isValidItineraryDetailDto(minimalDetail({ dayCount: 1.5 }))).toBe(false);
      expect(isValidItineraryDetailDto(minimalDetail({ tripId: '7' }))).toBe(false);
    });
  });

  describe('validateTripDayWindow', () => {
    it('accepts valid same-day windows from 1 to 16 hours', () => {
      expect(validateTripDayWindow('08:00', '20:00')).toEqual({ minutes: 720, error: null });
      expect(validateTripDayWindow('08:00', '09:00')).toEqual({ minutes: 60, error: null });
      expect(validateTripDayWindow('07:00', '23:00')).toEqual({ minutes: 960, error: null });
    });

    it('rejects overnight wrap, equal times, under 1 hour, over 16 hours, and invalid formats', () => {
      expect(validateTripDayWindow('22:00', '02:00').minutes).toBeNull();
      expect(validateTripDayWindow('22:00', '02:00').error).toContain('cùng ngày');
      expect(validateTripDayWindow('09:00', '09:00').minutes).toBeNull();
      expect(validateTripDayWindow('08:00', '08:45').minutes).toBeNull();
      expect(validateTripDayWindow('06:00', '23:00').minutes).toBeNull();
      expect(validateTripDayWindow('8:00', '16:00').minutes).toBeNull();
    });
  });

  describe('formatTripDateSpanFromStart', () => {
    it('formats start and end dates in dd/MM without timezone drift', () => {
      expect(formatTripDateSpanFromStart('2026-12-21', 3)).toBe('21/12 – 23/12');
      expect(formatTripDateSpanFromStart('2026-12-30', 4)).toBe('30/12 – 02/01');
      expect(formatTripDateSpanFromStart('invalid', 3)).toBeNull();
    });
  });
});
