'use client';

import { useCallback, useEffect, useState } from 'react';

import { getTripById, ItineraryHttpError } from '../services/schedulingApi';
import type { TripResponseDto } from '../types/schedulingTypes';

export type TripOverviewState = 'idle' | 'loading' | 'loaded' | 'hidden' | 'error';

export interface TripOverviewResult {
  state: TripOverviewState;
  trip: TripResponseDto | null;
  /** True only when the latest requested revision for the current tripId succeeded. */
  isFresh: boolean;
  /** True while a reload() is in flight with stale trip data still shown. */
  isRefreshing: boolean;
  /** True when the latest fetch failed with a transient error (5xx / network); never true on 403/404. */
  hasError: boolean;
  reload: () => void;
}

interface TripSnapshot {
  tripId: number;
  trip: TripResponseDto | null;
  settledRevision: number;
  outcome: 'loaded' | 'hidden' | 'error';
}

/**
 * Loads `GET /api/v1/trips/{tripId}` for a multi-day trip day.
 * - On 403/404 (e.g. a travel-group member who can only open one day), transitions silently to `hidden`.
 * - On `reload()`, keeps the previous `trip` so day tabs stay visible while setting `isFresh=false`
 *   so the accept action remains locked until fresh data (including accurate `lateMinutes`) arrives.
 * - On reload error (5xx/network), keeps the previous `trip`, sets `hasError=true` and keeps `isFresh=false`.
 */
export function useTripOverview(tripId: number | null | undefined): TripOverviewResult {
  const [revision, setRevision] = useState(0);
  const [snapshot, setSnapshot] = useState<TripSnapshot | null>(null);

  const reload = useCallback(() => {
    setRevision((prev) => prev + 1);
  }, []);

  useEffect(() => {
    if (tripId == null) return;

    const controller = new AbortController();
    let active = true;

    getTripById(tripId, { signal: controller.signal })
      .then((trip) => {
        if (!active) return;
        setSnapshot({
          tripId,
          trip,
          settledRevision: revision,
          outcome: 'loaded',
        });
      })
      .catch((error: unknown) => {
        if (!active) return;
        if (error instanceof DOMException && error.name === 'AbortError') return;
        if (error instanceof ItineraryHttpError && (error.status === 403 || error.status === 404)) {
          setSnapshot({
            tripId,
            trip: null,
            settledRevision: revision,
            outcome: 'hidden',
          });
          return;
        }
        setSnapshot((prev) => ({
          tripId,
          trip: prev && prev.tripId === tripId ? prev.trip : null,
          settledRevision: revision,
          outcome: 'error',
        }));
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, [tripId, revision]);

  if (tripId == null) {
    return {
      state: 'idle',
      trip: null,
      isFresh: false,
      isRefreshing: false,
      hasError: false,
      reload,
    };
  }

  const matched = snapshot && snapshot.tripId === tripId ? snapshot : null;
  if (!matched) {
    return {
      state: 'loading',
      trip: null,
      isFresh: false,
      isRefreshing: false,
      hasError: false,
      reload,
    };
  }

  const isSettled = matched.settledRevision === revision;
  if (!isSettled) {
    return {
      state: matched.trip ? 'loaded' : 'loading',
      trip: matched.trip,
      isFresh: false,
      isRefreshing: matched.trip !== null,
      hasError: false,
      reload,
    };
  }

  if (matched.outcome === 'hidden') {
    return {
      state: 'hidden',
      trip: null,
      isFresh: false,
      isRefreshing: false,
      hasError: false,
      reload,
    };
  }

  if (matched.outcome === 'error') {
    return {
      state: matched.trip ? 'loaded' : 'error',
      trip: matched.trip,
      isFresh: false,
      isRefreshing: false,
      hasError: true,
      reload,
    };
  }

  return {
    state: 'loaded',
    trip: matched.trip,
    isFresh: matched.trip !== null,
    isRefreshing: false,
    hasError: false,
    reload,
  };
}
