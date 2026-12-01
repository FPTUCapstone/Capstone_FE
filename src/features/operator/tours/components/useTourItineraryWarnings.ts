'use client';

import React from 'react';
import {
  evaluateItineraryWarningsPreview,
  type EvaluateItineraryWarningsInput,
} from '../services/operatorTourService';
import type { TourWarning } from '../types/tourLifecycle';

interface UseTourItineraryWarningsOptions extends EvaluateItineraryWarningsInput {
  enabled: boolean;
  initialWarnings?: TourWarning[];
}

export interface UseTourItineraryWarningsResult {
  warnings: TourWarning[];
  isChecking: boolean;
  checkError: string | null;
  retryCheck: () => void;
  setServerWarnings: (nextWarnings: TourWarning[] | undefined) => void;
}

function buildInputSignature(input: EvaluateItineraryWarningsInput): string {
  return JSON.stringify({
    durationDays: input.durationDays,
    timeZoneId: input.timeZoneId ?? 'Asia/Ho_Chi_Minh',
    transportMode: input.transportMode ?? null,
    firstDepartureStartAtUtc: input.firstDepartureStartAtUtc ?? null,
    itinerary: input.itinerary.map((day) => ({
      dayNo: day.dayNo,
      activities: day.activities.map((act) => ({
        id: '',
        poiName: '',
        transport: '',
        poiId: act.poiId ?? null,
        time: act.time,
        stayDurationMinutes: Number.isFinite(act.stayDurationMinutes) ? act.stayDurationMinutes : 0,
        transportModeToNext: act.transportModeToNext ?? null,
      })),
    })),
  });
}

function hasAnyValidPoi(itinerary: EvaluateItineraryWarningsInput['itinerary']): boolean {
  return itinerary.some((day) =>
    day.activities.some((act) => Number.isSafeInteger(Number(act.poiId)) && Number(act.poiId) > 0),
  );
}

/**
 * Debounced live itinerary feasibility evaluation with AbortController and monotonic sequence
 * guards so slow out-of-order responses never overwrite newer operator edits.
 */
export function useTourItineraryWarnings(
  options: UseTourItineraryWarningsOptions,
): UseTourItineraryWarningsResult {
  const {
    enabled,
    initialWarnings = [],
    itinerary,
    transportMode,
    timeZoneId,
    firstDepartureStartAtUtc,
    durationDays,
  } = options;

  const serverInitialKey = React.useMemo(() => JSON.stringify(initialWarnings), [initialWarnings]);
  const [previewState, setPreviewState] = React.useState<{
    forServerKey: string;
    forSignature: string;
    forRetryToken: number;
    warnings: TourWarning[];
    checkError: string | null;
  } | null>(null);
  const [retryToken, setRetryToken] = React.useState(0);

  const signature = React.useMemo(
    () =>
      buildInputSignature({
        itinerary,
        transportMode,
        timeZoneId,
        firstDepartureStartAtUtc,
        durationDays,
      }),
    [itinerary, transportMode, timeZoneId, firstDepartureStartAtUtc, durationDays],
  );

  const hasValidPoi = React.useMemo(() => hasAnyValidPoi(itinerary), [itinerary]);
  const [serverSnapshot, setServerSnapshot] = React.useState({
    key: serverInitialKey,
    signature: options.initialWarnings !== undefined ? signature : null,
  });
  if (serverSnapshot.key !== serverInitialKey) {
    // A save response may describe an earlier edit. Only the callback tied to that
    // submitted snapshot can publish its result; changed props alone cannot verify this form.
    setServerSnapshot({ key: serverInitialKey, signature: null });
  }
  const latestSignatureRef = React.useRef(signature);
  const latestSeqRef = React.useRef(0);
  const activeAbortRef = React.useRef<AbortController | null>(null);
  const debounceTimerRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);

  const setServerWarnings = React.useCallback(
    (nextWarnings: TourWarning[] | undefined) => {
      if (latestSignatureRef.current !== signature) return;
      latestSeqRef.current += 1;
      activeAbortRef.current?.abort();
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
        debounceTimerRef.current = null;
      }
      setPreviewState({
        forServerKey: serverInitialKey,
        forSignature: signature,
        forRetryToken: retryToken,
        warnings: nextWarnings ?? [],
        checkError: null,
      });
    },
    [serverInitialKey, signature, retryToken],
  );

  const retryCheck = React.useCallback(() => {
    setRetryToken((prev) => prev + 1);
  }, []);

  React.useEffect(() => {
    latestSignatureRef.current = signature;
    if (!enabled || !hasValidPoi) {
      latestSeqRef.current += 1;
      activeAbortRef.current?.abort();
      return;
    }

    // Avoid a redundant preview call immediately on load if the server already supplied warnings for this snapshot.
    if (serverSnapshot.signature === signature && retryToken === 0) {
      return;
    }

    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
    }

    const seq = ++latestSeqRef.current;
    debounceTimerRef.current = setTimeout(async () => {
      activeAbortRef.current?.abort();
      const controller = new AbortController();
      activeAbortRef.current = controller;
      try {
        // The serialized snapshot contains only fields that affect evaluation. Object identity
        // changes during a render must not abort or reissue an otherwise identical request.
        const input = JSON.parse(signature) as EvaluateItineraryWarningsInput;
        const next = await evaluateItineraryWarningsPreview(
          input,
          { signal: controller.signal },
        );
        if (latestSeqRef.current !== seq) return;
        setPreviewState({
          forServerKey: serverInitialKey,
          forSignature: signature,
          forRetryToken: retryToken,
          warnings: next,
          checkError: null,
        });
      } catch (error) {
        if (controller.signal.aborted) return;
        if (error instanceof DOMException && error.name === 'AbortError') return;
        if (latestSeqRef.current !== seq) return;
        setPreviewState({
          forServerKey: serverInitialKey,
          forSignature: signature,
          forRetryToken: retryToken,
          warnings: [],
          checkError:
            error instanceof Error && error.message.trim()
              ? error.message
              : 'Chưa thể kiểm tra thời gian di chuyển. Vui lòng thử lại.',
        });
      }
    }, 350);

    return () => {
      latestSeqRef.current += 1;
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
        debounceTimerRef.current = null;
      }
      activeAbortRef.current?.abort();
    };
  }, [
    enabled,
    hasValidPoi,
    signature,
    retryToken,
    serverInitialKey,
    serverSnapshot.signature,
  ]);

  const activePreview =
    enabled && hasValidPoi && previewState?.forServerKey === serverInitialKey
      && previewState.forSignature === signature && previewState.forRetryToken === retryToken
      ? previewState
      : null;
  const useServerWarnings = serverSnapshot.signature === signature && retryToken === 0;

  return {
    warnings: !enabled || !hasValidPoi
      ? (enabled ? [] : initialWarnings)
      : (activePreview?.warnings ?? (useServerWarnings ? initialWarnings : [])),
    isChecking: enabled && hasValidPoi && !activePreview && !useServerWarnings,
    checkError: enabled && hasValidPoi ? (activePreview?.checkError ?? null) : null,
    retryCheck,
    setServerWarnings,
  };
}
