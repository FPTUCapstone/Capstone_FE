import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { TourItineraryDay, TourTransportMode, TourWarning } from '../types/tourLifecycle';

const evaluateMock = vi.fn();

vi.mock('../services/operatorTourService', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../services/operatorTourService')>();
  return {
    ...actual,
    evaluateItineraryPreview: (...args: unknown[]) => evaluateMock(...args),
    evaluateItineraryWarningsPreview: (...args: unknown[]) => evaluateMock(...args),
  };
});

import { useTourItineraryWarnings } from './useTourItineraryWarnings';

function makeItinerary(secondTime: string): TourItineraryDay[] {
  return [
    {
      dayNo: 1,
      activities: [
        { id: '1', time: '08:00', poiId: 10, poiName: 'Điểm A', stayDurationMinutes: 60, transport: '' },
        { id: '2', time: secondTime, poiId: 20, poiName: 'Điểm B', stayDurationMinutes: 60, transport: '' },
      ],
    },
  ];
}

describe('useTourItineraryWarnings', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    evaluateMock.mockReset();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('ignores stale slow responses so newer valid edits are never overwritten (Case 20)', async () => {
    let resolveSlow!: (warnings: TourWarning[]) => void;
    const slowPromise = new Promise<TourWarning[]>((resolve) => {
      resolveSlow = resolve;
    });

    evaluateMock
      .mockReturnValueOnce(slowPromise)
      .mockResolvedValueOnce([]);

    const { result, rerender } = renderHook(
      ({ time, mode }: { time: string; mode: TourTransportMode | null }) =>
        useTourItineraryWarnings({
          enabled: true,
          itinerary: makeItinerary(time),
          transportMode: mode,
          durationDays: 1,
        }),
      { initialProps: { time: '09:15', mode: 'Car' as TourTransportMode | null } },
    );

    // Trigger first debounced preview (slow response pending).
    await act(async () => {
      await vi.advanceTimersByTimeAsync(400);
    });
    expect(evaluateMock).toHaveBeenCalledTimes(1);

    // Operator edits stop time to make schedule feasible; second response finishes fast with 0 warnings.
    rerender({ time: '11:30', mode: 'Car' });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(400);
      await Promise.resolve();
    });
    expect(evaluateMock).toHaveBeenCalledTimes(2);
    expect(result.current.warnings).toEqual([]);
    expect(result.current.isChecking).toBe(false);

    // Now the stale first slow request resolves late with an obsolete insufficient warning.
    await act(async () => {
      resolveSlow([
        { code: 'insufficient_travel_time', dayNo: 1, sequenceNo: 1, shortfallMinutes: 105 },
      ]);
      await Promise.resolve();
    });

    // Stale warning must NOT overwrite the newer clean state.
    expect(result.current.warnings).toEqual([]);
  });

  it('surfaces non-blocking error on provider failure and clears it on retry recovery', async () => {
    evaluateMock
      .mockRejectedValueOnce(new Error('Dịch vụ bản đồ tạm gián đoạn.'))
      .mockResolvedValueOnce([
        { code: 'insufficient_travel_time', dayNo: 1, sequenceNo: 1, shortfallMinutes: 45 },
      ]);

    const { result } = renderHook(() =>
      useTourItineraryWarnings({
        enabled: true,
        itinerary: makeItinerary('09:15'),
        transportMode: 'Car',
        durationDays: 1,
      }),
    );

    await act(async () => {
      await vi.advanceTimersByTimeAsync(400);
      await Promise.resolve();
    });

    expect(result.current.checkError).toContain('gián đoạn');
    expect(result.current.warnings).toEqual([]);

    act(() => {
      result.current.retryCheck();
    });

    await act(async () => {
      await vi.advanceTimersByTimeAsync(400);
      await Promise.resolve();
    });

    expect(result.current.checkError).toBeNull();
    expect(result.current.warnings).toHaveLength(1);
    expect(result.current.warnings[0].shortfallMinutes).toBe(45);
  });

  it('does not abort a pending preview when equivalent input objects are rendered again', async () => {
    let resolvePreview!: (warnings: TourWarning[]) => void;
    evaluateMock.mockImplementationOnce(() => new Promise<TourWarning[]>((resolve) => {
      resolvePreview = resolve;
    }));
    const { result, rerender } = renderHook(() => useTourItineraryWarnings({
      enabled: true,
      itinerary: makeItinerary('09:15'),
      transportMode: 'Car',
      durationDays: 1,
    }));
    await act(async () => { await vi.advanceTimersByTimeAsync(400); });
    const signal = evaluateMock.mock.calls[0][1].signal as AbortSignal;
    rerender();
    expect(signal.aborted).toBe(false);
    await act(async () => {
      resolvePreview([{ code: 'insufficient_travel_time', dayNo: 1, sequenceNo: 1 }]);
      await Promise.resolve();
      await vi.advanceTimersByTimeAsync(1000);
    });
    expect(result.current.warnings).toHaveLength(1);
    expect(evaluateMock).toHaveBeenCalledTimes(1);
  });

  it('clears warnings from the previous itinerary immediately after a leg changes', () => {
    const oldWarning: TourWarning = { code: 'insufficient_travel_time', dayNo: 1, sequenceNo: 1 };
    const { result, rerender } = renderHook(({ time }) => useTourItineraryWarnings({
      enabled: true,
      initialWarnings: [oldWarning],
      itinerary: makeItinerary(time),
      transportMode: 'Car',
      durationDays: 1,
    }), { initialProps: { time: '09:15' } });
    expect(result.current.warnings).toEqual([oldWarning]);
    rerender({ time: '11:30' });
    expect(result.current.warnings).toEqual([]);
    expect(result.current.isChecking).toBe(true);
  });

  it('reuses a completed server check with no warnings until the itinerary changes', async () => {
    const { result } = renderHook(() => useTourItineraryWarnings({
      enabled: true,
      initialWarnings: [],
      itinerary: makeItinerary('11:30'),
      transportMode: 'Car',
      durationDays: 1,
    }));
    await act(async () => { await vi.advanceTimersByTimeAsync(1000); });
    expect(evaluateMock).not.toHaveBeenCalled();
    expect(result.current.isChecking).toBe(false);
  });

  it('ignores warnings from an earlier save response after the operator edits again', async () => {
    const oldWarnings: TourWarning[] = [{ code: 'insufficient_travel_time', dayNo: 1, sequenceNo: 1 }];
    evaluateMock.mockResolvedValue([]);
    const { result, rerender } = renderHook(({ time, initialWarnings }) => useTourItineraryWarnings({
      enabled: true, itinerary: makeItinerary(time), transportMode: 'Car',
      durationDays: 1, initialWarnings,
    }), { initialProps: { time: '09:15', initialWarnings: [] as TourWarning[] } });
    const finishOldSave = result.current.setServerWarnings;
    rerender({ time: '11:30', initialWarnings: [] });
    await act(async () => { await vi.advanceTimersByTimeAsync(400); });
    expect(result.current.warnings).toEqual([]);
    act(() => { finishOldSave(oldWarnings); });
    rerender({ time: '11:30', initialWarnings: oldWarnings });
    expect(result.current.warnings).toEqual([]);
  });
});
