import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  acceptItinerary,
  createTrip,
  getTripById,
  ITINERARY_INVALID_STATE_CODE,
  ITINERARY_INVALID_STATE_MESSAGE,
  ItineraryHttpError,
  listMyItineraries,
  regenerateItinerary,
  TRIP_PLACE_USED_ON_ANOTHER_DAY_CODE,
  TripPlaceUsedOnAnotherDayError,
  updateItineraryStops,
  type SchedulingApiError,
} from '../services/schedulingApi';
import type { CreateTripPayload, TripResponseDto } from '../types/schedulingTypes';
import { describePlaceUsedOnAnotherDay } from '../utils/itineraryPresentation';

const sampleTripPayload: CreateTripPayload = {
  title: 'Đà Nẵng 3 ngày',
  startDate: '2026-12-21',
  days: [
    { startTime: '08:00', endTime: '20:00' },
    { startTime: '09:00', endTime: '18:00' },
    { startTime: '08:00', endTime: '20:00' },
  ],
  timeZoneId: 'Asia/Ho_Chi_Minh',
  startLatitude: 16.0544,
  startLongitude: 108.2022,
  startLocationName: 'Sân bay Đà Nẵng',
  explorationLatitude: 16.0471,
  explorationLongitude: 108.2068,
  searchRadiusKm: 10,
  endPoiId: null,
  lodgingPoiId: 3801,
  transportMode: 'Motorbike',
  budgetVnd: 2_000_000,
  mandatoryPoiIds: [12, 40],
  restPreference: 'Auto',
  allowShorterVisits: false,
  lunchBreak: false,
};

const sampleTripResponse: TripResponseDto = {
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
};

function jsonRes(status: number, body: unknown, headers: Record<string, string> = {}) {
  const headerMap = new Headers(headers);
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: headerMap,
    json: async () => body,
  };
}

describe('UC-10 multi-day trips API client', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  describe('createTrip', () => {
    it('sends POST /trips with Idempotency-Key and Bearer token and validates 201 response', async () => {
      global.fetch = vi.fn().mockResolvedValueOnce(jsonRes(201, sampleTripResponse));

      const result = await createTrip(sampleTripPayload, {
        accessToken: 'token-1',
        idempotencyKey: 'key-123',
      });

      expect(global.fetch).toHaveBeenCalledWith(
        expect.stringContaining('/trips'),
        expect.objectContaining({
          method: 'POST',
          headers: expect.objectContaining({
            'Content-Type': 'application/json',
            'Idempotency-Key': 'key-123',
            Authorization: 'Bearer token-1',
          }),
          body: JSON.stringify(sampleTripPayload),
        }),
      );
      expect(result.tripId).toBe(7);
      expect(result.days).toHaveLength(3);
    });

    it('rejects malformed 201 response with 502 server.invalid_contract', async () => {
      global.fetch = vi.fn().mockResolvedValueOnce(jsonRes(201, { tripId: 7 }));

      await expect(createTrip(sampleTripPayload)).rejects.toMatchObject({
        code: 'server.invalid_contract',
        status: 502,
      });
    });

    it('maps 404 (BE flag off) to Vietnamese unavailable message', async () => {
      global.fetch = vi.fn().mockResolvedValueOnce(jsonRes(404, {}));

      await expect(createTrip(sampleTripPayload)).rejects.toMatchObject({
        status: 404,
        message: expect.stringContaining('chưa được mở'),
      });
    });

    it('maps 422 planning.constraints_infeasible with English BE title + dayNo to Vietnamese naming the day', async () => {
      global.fetch = vi.fn().mockResolvedValueOnce(
        jsonRes(422, {
          title: 'Day 2: No feasible itinerary within constraints.',
          errorCode: 'planning.constraints_infeasible',
          dayNo: 2,
        }),
      );

      let caught: SchedulingApiError | null = null;
      try {
        await createTrip(sampleTripPayload);
      } catch (e) {
        caught = e as SchedulingApiError;
      }
      expect(caught).not.toBeNull();
      expect(caught?.status).toBe(422);
      expect(caught?.code).toBe('planning.constraints_infeasible');
      expect(caught?.dayNo).toBe(2);
      expect(caught?.message).toContain('Ngày 2');
      expect(caught?.message).not.toContain('No feasible itinerary');
    });

    it('maps 422 trip.lodging_unavailable to Vietnamese message', async () => {
      global.fetch = vi.fn().mockResolvedValueOnce(
        jsonRes(422, {
          title: 'The selected lodging is unavailable.',
          errorCode: 'trip.lodging_unavailable',
        }),
      );

      await expect(createTrip(sampleTripPayload)).rejects.toMatchObject({
        status: 422,
        code: 'trip.lodging_unavailable',
        message: expect.stringContaining('Cơ sở lưu trú'),
      });
    });

    it('reads Retry-After header and fallback retryAfterSeconds on 429', async () => {
      global.fetch = vi.fn().mockResolvedValueOnce(
        jsonRes(
          429,
          { title: 'Too many requests', errorCode: 'planning.generation_cooldown' },
          { 'Retry-After': '15' },
        ),
      );

      let caught: SchedulingApiError | null = null;
      try {
        await createTrip(sampleTripPayload);
      } catch (e) {
        caught = e as SchedulingApiError;
      }
      expect(caught?.status).toBe(429);
      expect(caught?.retryAfterSeconds).toBe(15);
      expect(caught?.message).toContain('15 giây');

      global.fetch = vi.fn().mockResolvedValueOnce(
        jsonRes(429, {
          title: 'Rate limited',
          errorCode: 'planning.generation_rate_limited',
          retryAfterSeconds: 22,
        }),
      );
      await expect(createTrip(sampleTripPayload)).rejects.toMatchObject({
        status: 429,
        retryAfterSeconds: 22,
        message: expect.stringContaining('22 giây'),
      });
    });

    it('maps 409 mismatch/contended and 503 transient errors to Vietnamese', async () => {
      global.fetch = vi.fn().mockResolvedValueOnce(
        jsonRes(409, {
          title: 'Idempotency mismatch',
          errorCode: 'planning.idempotency_key_payload_mismatch',
        }),
      );
      await expect(createTrip(sampleTripPayload)).rejects.toMatchObject({
        status: 409,
        code: 'planning.idempotency_key_payload_mismatch',
        message: expect.stringContaining('không khớp'),
      });

      global.fetch = vi.fn().mockResolvedValueOnce(
        jsonRes(409, {
          title: 'Busy',
          errorCode: 'planning.generation_contended',
        }),
      );
      await expect(createTrip(sampleTripPayload)).rejects.toMatchObject({
        status: 409,
        code: 'planning.generation_contended',
        message: expect.stringContaining('đang bận'),
      });

      global.fetch = vi.fn().mockResolvedValueOnce(
        jsonRes(503, {
          title: 'Routing down',
          errorCode: 'planning.routing_provider_unavailable',
        }),
      );
      await expect(createTrip(sampleTripPayload)).rejects.toMatchObject({
        status: 503,
        code: 'planning.routing_provider_unavailable',
        message: expect.stringContaining('quãng đường'),
      });

      global.fetch = vi.fn().mockResolvedValueOnce(
        jsonRes(503, {
          title: 'Timeout',
          errorCode: 'planning.generation_timeout',
        }),
      );
      await expect(createTrip(sampleTripPayload)).rejects.toMatchObject({
        status: 503,
        code: 'planning.generation_timeout',
        message: expect.stringContaining('thời gian cho phép'),
      });
    });
  });

  describe('getTripById', () => {
    it('loads a valid trip on 200 and skips fetch on invalid id', async () => {
      global.fetch = vi.fn().mockResolvedValueOnce(jsonRes(200, sampleTripResponse));
      const trip = await getTripById(7, { accessToken: 'tok' });
      expect(trip.tripId).toBe(7);
      expect(global.fetch).toHaveBeenCalledWith(
        expect.stringContaining('/trips/7'),
        expect.objectContaining({
          headers: expect.objectContaining({ Authorization: 'Bearer tok' }),
        }),
      );

      global.fetch = vi.fn();
      await expect(getTripById('abc')).rejects.toMatchObject({ status: 404, code: 'trip.invalid_id' });
      expect(global.fetch).not.toHaveBeenCalled();
    });

    it('maps 403 trip.access_denied, 404 trip.not_found, and preserves AbortError', async () => {
      global.fetch = vi.fn().mockResolvedValueOnce(
        jsonRes(403, { title: 'Access denied', errorCode: 'trip.access_denied' }),
      );
      await expect(getTripById(7)).rejects.toMatchObject({
        status: 403,
        code: 'trip.access_denied',
      });

      global.fetch = vi.fn().mockResolvedValueOnce(
        jsonRes(404, { title: 'Not found', errorCode: 'trip.not_found' }),
      );
      await expect(getTripById(7)).rejects.toMatchObject({
        status: 404,
        code: 'trip.not_found',
      });

      const abortError = new DOMException('Aborted', 'AbortError');
      global.fetch = vi.fn().mockRejectedValueOnce(abortError);
      await expect(getTripById(7)).rejects.toBe(abortError);
    });
  });

  describe('listMyItineraries groupTrips option', () => {
    it('omits groupTrips by default and appends &groupTrips=true when requested', async () => {
      global.fetch = vi
        .fn()
        .mockResolvedValueOnce(jsonRes(200, { items: [], page: 1, pageSize: 20, totalCount: 0 }))
        .mockResolvedValueOnce(jsonRes(200, { items: [], page: 1, pageSize: 20, totalCount: 0 }));

      await listMyItineraries(1, 20, { accessToken: 'tok' });
      expect((global.fetch as ReturnType<typeof vi.fn>).mock.calls[0][0]).not.toContain('groupTrips');

      await listMyItineraries(1, 20, { accessToken: 'tok', groupTrips: true });
      expect((global.fetch as ReturnType<typeof vi.fn>).mock.calls[1][0]).toContain(
        'groupTrips=true',
      );
    });
  });

  describe('mutateItinerary new multi-day error codes', () => {
    it('throws TripPlaceUsedOnAnotherDayError with poiId and dayNo on 422 trip.place_used_on_another_day', async () => {
      global.fetch = vi.fn().mockResolvedValueOnce(
        jsonRes(422, {
          title: 'This place is already on Day 1 of this trip.',
          errorCode: TRIP_PLACE_USED_ON_ANOTHER_DAY_CODE,
          poiId: 99,
          dayNo: 1,
        }),
      );

      let caught: unknown = null;
      try {
        await updateItineraryStops(102, [{ poiId: 99 }]);
      } catch (e) {
        caught = e;
      }
      expect(caught).toBeInstanceOf(TripPlaceUsedOnAnotherDayError);
      expect(caught).toBeInstanceOf(ItineraryHttpError);
      const err = caught as TripPlaceUsedOnAnotherDayError;
      expect(err.status).toBe(422);
      expect(err.code).toBe(TRIP_PLACE_USED_ON_ANOTHER_DAY_CODE);
      expect(err.poiId).toBe(99);
      expect(err.dayNo).toBe(1);
      expect(err.message).toContain('Ngày 1');

      expect(describePlaceUsedOnAnotherDay({ poiId: 99, dayNo: 1 }, () => 'Công viên 29/3')).toBe(
        'Không thể thêm "Công viên 29/3" vì địa điểm này đã nằm trong Ngày 1 của chuyến đi.',
      );
      expect(describePlaceUsedOnAnotherDay({ poiId: 99, dayNo: 2 })).toBe(
        'Địa điểm này đã nằm trong Ngày 2 của chuyến đi. Mỗi địa điểm chỉ có thể xuất hiện ở một ngày.',
      );
    });

    it('maps 422 itinerary.invalid_state on regenerate and accept to the shared generic Vietnamese message', async () => {
      global.fetch = vi.fn().mockResolvedValueOnce(
        jsonRes(422, {
          title: 'This day has already finished and can no longer be regenerated.',
          errorCode: ITINERARY_INVALID_STATE_CODE,
        }),
      );
      await expect(regenerateItinerary(101)).rejects.toMatchObject({
        status: 422,
        code: ITINERARY_INVALID_STATE_CODE,
        message: ITINERARY_INVALID_STATE_MESSAGE,
      });

      global.fetch = vi.fn().mockResolvedValueOnce(
        jsonRes(422, {
          title: 'Cannot accept a completed itinerary.',
          errorCode: ITINERARY_INVALID_STATE_CODE,
        }),
      );
      await expect(acceptItinerary(101)).rejects.toMatchObject({
        status: 422,
        code: ITINERARY_INVALID_STATE_CODE,
        message: 'Lịch trình này đã hoàn tất hoặc đã hủy nên không thể thay đổi.',
      });
    });
  });
});
