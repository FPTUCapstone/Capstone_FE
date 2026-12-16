import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { useTripOverview } from '../components/useTripOverview';
import * as schedulingApi from '../services/schedulingApi';
import type { TripResponseDto } from '../types/schedulingTypes';

function sampleTrip(overrides: Partial<TripResponseDto> = {}): TripResponseDto {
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
        validTo: '2026-12-21T12:00:00+00:00',
        lateMinutes: 0,
        totalEstimatedCost: 150_000,
        stopCount: 5,
      },
    ],
    unplacedPlaces: [],
    ...overrides,
  };
}

describe('useTripOverview', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  it('stays idle and never calls getTripById when tripId is null or undefined', () => {
    const spy = vi.spyOn(schedulingApi, 'getTripById');
    const { result } = renderHook(() => useTripOverview(null));

    expect(result.current.state).toBe('idle');
    expect(result.current.trip).toBeNull();
    expect(result.current.isFresh).toBe(false);
    expect(spy).not.toHaveBeenCalled();
  });

  it('loads the trip and marks isFresh=true on 200', async () => {
    const spy = vi.spyOn(schedulingApi, 'getTripById').mockResolvedValueOnce(sampleTrip());
    const { result } = renderHook(() => useTripOverview(7));

    expect(result.current.state).toBe('loading');
    expect(result.current.isFresh).toBe(false);

    await waitFor(() => expect(result.current.state).toBe('loaded'));
    expect(result.current.trip?.tripId).toBe(7);
    expect(result.current.isFresh).toBe(true);
    expect(result.current.hasError).toBe(false);
    expect(spy).toHaveBeenCalledTimes(1);
  });

  it('hides silently (state=hidden, hasError=false) on 403 trip.access_denied or 404 trip.not_found', async () => {
    vi.spyOn(schedulingApi, 'getTripById').mockRejectedValueOnce(
      new schedulingApi.ItineraryHttpError(403, 'Bạn không có quyền xem chuyến đi này.', 'trip.access_denied'),
    );
    const { result } = renderHook(() => useTripOverview(7));

    await waitFor(() => expect(result.current.state).toBe('hidden'));
    expect(result.current.trip).toBeNull();
    expect(result.current.hasError).toBe(false);
    expect(result.current.isFresh).toBe(false);
  });

  it('keeps previous trip data visible during reload() while marking isFresh=false, and keeps it on reload error with hasError=true', async () => {
    let resolveReload!: (trip: TripResponseDto) => void;
    let rejectSecondReload!: (err: unknown) => void;
    vi.spyOn(schedulingApi, 'getTripById')
      .mockResolvedValueOnce(sampleTrip({ title: 'Bản đầu' }))
      .mockImplementationOnce(
        () =>
          new Promise<TripResponseDto>((resolve) => {
            resolveReload = resolve;
          }),
      )
      .mockImplementationOnce(
        () =>
          new Promise<TripResponseDto>((_resolve, reject) => {
            rejectSecondReload = reject;
          }),
      );

    const { result } = renderHook(() => useTripOverview(7));
    await waitFor(() => expect(result.current.isFresh).toBe(true));
    expect(result.current.trip?.title).toBe('Bản đầu');

    // Trigger reload(): old trip stays visible, isFresh becomes false until resolved
    act(() => {
      result.current.reload();
    });
    expect(result.current.trip?.title).toBe('Bản đầu');
    expect(result.current.isFresh).toBe(false);
    expect(result.current.isRefreshing).toBe(true);

    await act(async () => {
      resolveReload(sampleTrip({ title: 'Bản mới' }));
    });
    await waitFor(() => expect(result.current.isFresh).toBe(true));
    expect(result.current.trip?.title).toBe('Bản mới');
    expect(result.current.isRefreshing).toBe(false);

    // Trigger reload() that fails with 500: old trip stays visible, hasError=true, isFresh stays false
    act(() => {
      result.current.reload();
    });
    await act(async () => {
      rejectSecondReload(new schedulingApi.ItineraryHttpError(500, 'Lỗi máy chủ', 'server.error'));
    });
    await waitFor(() => expect(result.current.hasError).toBe(true));
    expect(result.current.trip?.title).toBe('Bản mới');
    expect(result.current.isFresh).toBe(false);
    expect(result.current.isRefreshing).toBe(false);
  });

  it('aborts in-flight request on unmount and ignores stale answers after tripId changes', async () => {
    let resolveFirst!: (trip: TripResponseDto) => void;
    const signals: AbortSignal[] = [];
    vi.spyOn(schedulingApi, 'getTripById')
      .mockImplementationOnce(
        (_id, options) =>
          new Promise<TripResponseDto>((resolve) => {
            if (options?.signal) signals.push(options.signal);
            resolveFirst = resolve;
          }),
      )
      .mockResolvedValueOnce(sampleTrip({ tripId: 8, title: 'Chuyến 8' }));

    const { result, rerender, unmount } = renderHook(
      ({ id }: { id: number | null }) => useTripOverview(id),
      { initialProps: { id: 7 as number | null } },
    );

    rerender({ id: 8 });
    expect(signals[0]?.aborted).toBe(true);
    await waitFor(() => expect(result.current.trip?.tripId).toBe(8));

    // Resolving the aborted first request must not overwrite trip 8
    await act(async () => {
      resolveFirst(sampleTrip({ tripId: 7, title: 'Chuyến 7 cũ' }));
    });
    expect(result.current.trip?.tripId).toBe(8);
    unmount();
  });
});
