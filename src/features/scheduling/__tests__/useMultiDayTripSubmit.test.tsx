import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { useMultiDayTripSubmit } from '../components/useMultiDayTripSubmit';
import * as schedulingApi from '../services/schedulingApi';
import type { CreateTripPayload, TripResponseDto } from '../types/schedulingTypes';

function samplePayload(overrides: Partial<CreateTripPayload> = {}): CreateTripPayload {
  return {
    title: 'Đà Nẵng 2 ngày',
    startDate: '2099-05-20',
    days: [
      { startTime: '08:00', endTime: '20:00' },
      { startTime: '08:00', endTime: '20:00' },
    ],
    timeZoneId: 'Asia/Ho_Chi_Minh',
    startLatitude: 16.054,
    startLongitude: 108.202,
    startLocationName: 'Sân bay Đà Nẵng',
    explorationLatitude: 16.06,
    explorationLongitude: 108.23,
    searchRadiusKm: 10,
    endPoiId: null,
    lodgingPoiId: null,
    transportMode: 'Motorbike',
    budgetVnd: 1_500_000,
    mandatoryPoiIds: [1001],
    restPreference: 'Auto',
    allowShorterVisits: false,
    lunchBreak: false,
    ...overrides,
  };
}

function sampleTrip(): TripResponseDto {
  return {
    tripId: 9,
    title: 'Đà Nẵng 2 ngày',
    startDate: '2099-05-20',
    dayCount: 2,
    timeZoneId: 'Asia/Ho_Chi_Minh',
    budgetVnd: 1_500_000,
    lodging: null,
    days: [
      {
        dayNo: 1,
        date: '2099-05-20',
        itineraryId: 501,
        schedulingRequestId: 601,
        status: 'Draft',
        validFrom: '2099-05-20T01:00:00+00:00',
        validTo: '2099-05-20T13:00:00+00:00',
        lateMinutes: 0,
        totalEstimatedCost: 200_000,
        stopCount: 3,
      },
      {
        dayNo: 2,
        date: '2099-05-21',
        itineraryId: 502,
        schedulingRequestId: 602,
        status: 'Draft',
        validFrom: '2099-05-21T01:00:00+00:00',
        validTo: '2099-05-21T13:00:00+00:00',
        lateMinutes: 0,
        totalEstimatedCost: 200_000,
        stopCount: 3,
      },
    ],
    unplacedPlaces: [],
  };
}

describe('useMultiDayTripSubmit', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('reuses the exact same Idempotency-Key across 503 and 409 contended retries, then generates a new key on payload change or 409 mismatch', async () => {
    const keySpy = vi
      .spyOn(schedulingApi, 'generateIdempotencyKey')
      .mockReturnValueOnce('key-1')
      .mockReturnValueOnce('key-2')
      .mockReturnValueOnce('key-3');
    const createTripSpy = vi
      .spyOn(schedulingApi, 'createTrip')
      .mockRejectedValueOnce({
        code: 'planning.routing_provider_unavailable',
        message: 'Tạm gián đoạn',
        status: 503,
      })
      .mockRejectedValueOnce({
        code: 'planning.generation_contended',
        message: 'Đang bận',
        status: 409,
      })
      .mockRejectedValueOnce({
        code: 'planning.idempotency_key_payload_mismatch',
        message: 'Không khớp',
        status: 409,
      })
      .mockResolvedValueOnce(sampleTrip());

    const onSuccessTrip = vi.fn();
    const { result } = renderHook(() => useMultiDayTripSubmit({ onSuccessTrip }));

    const p1 = samplePayload();
    await act(async () => {
      const r1 = await result.current.submitTrip(p1);
      expect(r1.ok).toBe(false);
    });
    // Retry same payload after 503 -> must reuse key-1
    await act(async () => {
      const r2 = await result.current.submitTrip(p1);
      expect(r2.ok).toBe(false);
    });
    // Retry same payload after 409 contended -> must still reuse key-1
    await act(async () => {
      const r3 = await result.current.submitTrip(p1);
      expect(r3.ok).toBe(false);
    });
    // After 409 mismatch, next submit must generate key-2
    await act(async () => {
      const r4 = await result.current.submitTrip(p1);
      expect(r4.ok).toBe(true);
    });

    expect(createTripSpy.mock.calls[0][1]?.idempotencyKey).toBe('key-1');
    expect(createTripSpy.mock.calls[1][1]?.idempotencyKey).toBe('key-1');
    expect(createTripSpy.mock.calls[2][1]?.idempotencyKey).toBe('key-1');
    expect(createTripSpy.mock.calls[3][1]?.idempotencyKey).toBe('key-2');
    expect(onSuccessTrip).toHaveBeenCalledWith(sampleTrip());
    expect(keySpy).toHaveBeenCalledTimes(2);
  });

  it('starts a countdown on 429 Retry-After and counts down to 0', async () => {
    vi.useFakeTimers();
    vi.spyOn(schedulingApi, 'createTrip').mockRejectedValueOnce({
      code: 'planning.generation_rate_limited',
      message: 'Bạn vừa tạo lịch trình liên tiếp. Vui lòng chờ 3 giây rồi thử lại.',
      status: 429,
      retryAfterSeconds: 3,
    });

    const { result } = renderHook(() => useMultiDayTripSubmit());

    await act(async () => {
      const res = await result.current.submitTrip(samplePayload());
      expect(res.ok).toBe(false);
    });
    expect(result.current.rateLimitRemainingSeconds).toBe(3);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(2000);
    });
    expect(result.current.rateLimitRemainingSeconds).toBe(1);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(1000);
    });
    expect(result.current.rateLimitRemainingSeconds).toBe(0);
  });

  it('reuses the exact same Idempotency-Key on 500, 502 (malformed 201 body), and 504 errors', async () => {
    const keySpy = vi
      .spyOn(schedulingApi, 'generateIdempotencyKey')
      .mockReturnValueOnce('server-err-key-1')
      .mockReturnValueOnce('server-err-key-2');
    const createTripSpy = vi
      .spyOn(schedulingApi, 'createTrip')
      .mockRejectedValueOnce({
        code: 'trip.create_failed',
        message: 'Lỗi máy chủ',
        status: 500,
      })
      .mockRejectedValueOnce({
        code: 'server.malformed_response',
        message: 'Dữ liệu phản hồi từ máy chủ không hợp lệ.',
        status: 502,
      })
      .mockRejectedValueOnce({
        code: 'trip.create_failed',
        message: 'Gateway timeout',
        status: 504,
      })
      .mockResolvedValueOnce(sampleTrip());

    const { result } = renderHook(() => useMultiDayTripSubmit());
    const p1 = samplePayload();

    for (let i = 0; i < 3; i++) {
      await act(async () => {
        const res = await result.current.submitTrip(p1);
        expect(res.ok).toBe(false);
      });
    }
    await act(async () => {
      const res = await result.current.submitTrip(p1);
      expect(res.ok).toBe(true);
    });

    expect(createTripSpy).toHaveBeenCalledTimes(4);
    expect(createTripSpy.mock.calls[0][1]?.idempotencyKey).toBe('server-err-key-1');
    expect(createTripSpy.mock.calls[1][1]?.idempotencyKey).toBe('server-err-key-1');
    expect(createTripSpy.mock.calls[2][1]?.idempotencyKey).toBe('server-err-key-1');
    expect(createTripSpy.mock.calls[3][1]?.idempotencyKey).toBe('server-err-key-1');
    expect(keySpy).toHaveBeenCalledTimes(1);
  });
});
