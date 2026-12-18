'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

import {
  createTrip,
  generateIdempotencyKey,
  type SchedulingApiError,
} from '../services/schedulingApi';
import type { CreateTripPayload, TripResponseDto } from '../types/schedulingTypes';

interface PendingTripAttempt {
  payloadFingerprint: string;
  idempotencyKey: string;
}

export type SubmitTripResult =
  | { ok: true; trip: TripResponseDto }
  | {
      ok: false;
      title: string;
      message: string;
      status?: number;
      code?: string;
      dayNo?: number;
    };

interface UseMultiDayTripSubmitOptions {
  onSuccessTrip?: (trip: TripResponseDto) => void;
}

/**
 * Handles `POST /api/v1/trips` with Idempotency-Key reuse across transient errors
 * (`503`, `409 planning.generation_contended`, network), key reset on `409 mismatch`
 * or payload edits, `429 Retry-After` countdown, and `422` Vietnamese error reporting
 * without calling `previewSchedulingRequest` or opening `InfeasibleScheduleDialog`.
 */
export function useMultiDayTripSubmit({ onSuccessTrip }: UseMultiDayTripSubmitOptions = {}) {
  const attemptRef = useRef<PendingTripAttempt | null>(null);
  const [isSubmittingTrip, setIsSubmittingTrip] = useState(false);
  const [rateLimitRemainingSeconds, setRateLimitRemainingSeconds] = useState(0);

  useEffect(() => {
    if (rateLimitRemainingSeconds <= 0) return;
    const timer = setInterval(() => {
      setRateLimitRemainingSeconds((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => clearInterval(timer);
  }, [rateLimitRemainingSeconds]);

  const resetTripAttempt = useCallback(() => {
    attemptRef.current = null;
  }, []);

  const submitTrip = useCallback(
    async (payload: CreateTripPayload): Promise<SubmitTripResult> => {
      const fingerprint = JSON.stringify(payload);
      let idempotencyKey: string;
      if (attemptRef.current?.payloadFingerprint === fingerprint) {
        idempotencyKey = attemptRef.current.idempotencyKey;
      } else {
        idempotencyKey = generateIdempotencyKey();
        attemptRef.current = {
          payloadFingerprint: fingerprint,
          idempotencyKey,
        };
      }

      setIsSubmittingTrip(true);
      try {
        const trip = await createTrip(payload, { idempotencyKey });
        attemptRef.current = null;
        onSuccessTrip?.(trip);
        return { ok: true, trip };
      } catch (err: unknown) {
        const apiErr = (err ?? {}) as Partial<SchedulingApiError>;
        const status = apiErr.status;
        const code = apiErr.code;

        const shouldKeepKey =
          (typeof status === 'number' && status >= 500) ||
          code === 'planning.generation_contended' ||
          code === 'network.unavailable';
        if (!shouldKeepKey) {
          attemptRef.current = null;
        }

        if (status === 429 && typeof apiErr.retryAfterSeconds === 'number' && apiErr.retryAfterSeconds > 0) {
          setRateLimitRemainingSeconds(apiErr.retryAfterSeconds);
        }

        const title =
          status === 422
            ? 'Không thể xếp lịch chuyến nhiều ngày'
            : status === 429
              ? 'Vui lòng chờ trước khi tạo tiếp'
              : 'Không thể tạo chuyến đi lúc này';

        return {
          ok: false,
          title,
          message:
            apiErr.message ||
            'Không thể tạo chuyến đi lúc này. Vui lòng kiểm tra lại thông tin và thử lại.',
          status,
          code,
          dayNo: apiErr.dayNo,
        };
      } finally {
        setIsSubmittingTrip(false);
      }
    },
    [onSuccessTrip],
  );

  return {
    isSubmittingTrip,
    rateLimitRemainingSeconds,
    /** The one-day request shares the same limit and countdown. */
    startRateLimitCountdown: setRateLimitRemainingSeconds,
    submitTrip,
    resetTripAttempt,
  };
}
