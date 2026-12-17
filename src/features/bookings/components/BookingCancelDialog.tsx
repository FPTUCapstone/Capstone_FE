'use client';

import { useEffect, useMemo, useState } from 'react';

import {
  fetchBookingCancellationPreview,
  submitBookingCancellation,
  type BookingCancellationResponse,
  type BookingCancellationPreview,
} from '../services/cancellationApi';
import { cancellationMessages as m } from './cancellationMessages';

const CONFIRMATION_CODE = 'booking.cancellation.confirmation_required';

type Mode = 'full' | 'partial';

interface BookingCancelDialogProps {
  bookingId: string;
  onClose: () => void;
  onCancelled: (result: BookingCancellationResponse) => void;
}

function formatVnd(amount: number): string {
  return `${amount.toLocaleString('vi-VN')} ₫`;
}

export function BookingCancelDialog({ bookingId, onClose, onCancelled }: BookingCancelDialogProps) {
  const [basePreview, setBasePreview] = useState<BookingCancellationPreview | null>(null);
  // Keyed by the selection it was computed for, so a stale answer is never shown.
  const [partialPreview, setPartialPreview] = useState<{ key: string; data: BookingCancellationPreview } | null>(null);
  const [loading, setLoading] = useState(true);
  const [mode, setMode] = useState<Mode>('full');
  const [selected, setSelected] = useState<number[]>([]);
  const [confirmed, setConfirmed] = useState(false);
  const [reasonDetail, setReasonDetail] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // A different selection is a different request, so it needs its own idempotency key.
  const [idempotencyKey, setIdempotencyKey] = useState(() => crypto.randomUUID());

  useEffect(() => {
    let active = true;
    fetchBookingCancellationPreview(bookingId).then((result) => {
      if (!active) return;
      if (result.ok) setBasePreview(result.data);
      else setError(m.failed);
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, [bookingId]);

  const activeParticipants = useMemo(
    () => (basePreview?.participants ?? []).filter((participant) => !participant.isCancelled),
    [basePreview],
  );
  const cancelledParticipants = useMemo(
    () => (basePreview?.participants ?? []).filter((participant) => participant.isCancelled),
    [basePreview],
  );
  const partialAvailable = Boolean(basePreview?.partialCancellationAvailable) && activeParticipants.length > 1;
  const selectionCoversAll = selected.length >= activeParticipants.length;
  const selectionKey = selected.join(',');
  const wantsPartialPreview = mode === 'partial' && selected.length > 0 && !selectionCoversAll;

  useEffect(() => {
    if (!wantsPartialPreview) return;
    let active = true;
    fetchBookingCancellationPreview(bookingId, selectionKey.split(',').map(Number)).then((result) => {
      if (!active) return;
      if (result.ok) setPartialPreview({ key: selectionKey, data: result.data });
      else setError(m.failed);
    });
    return () => {
      active = false;
    };
  }, [bookingId, selectionKey, wantsPartialPreview]);

  const preview = mode === 'partial'
    ? (wantsPartialPreview && partialPreview?.key === selectionKey ? partialPreview.data : null)
    : basePreview;
  const needsConfirmation = preview?.blockingReasonCode === CONFIRMATION_CODE;
  const partialSelectionValid = mode === 'full' || (selected.length > 0 && !selectionCoversAll);
  const canConfirm =
    Boolean(preview?.canCancel) && partialSelectionValid && (!needsConfirmation || confirmed) && !submitting;

  function switchMode(next: Mode) {
    setMode(next);
    setConfirmed(false);
    setError(null);
    setIdempotencyKey(crypto.randomUUID());
  }

  function toggleParticipant(participantId: number) {
    setSelected((current) =>
      current.includes(participantId)
        ? current.filter((id) => id !== participantId)
        : [...current, participantId].sort((a, b) => a - b),
    );
    setConfirmed(false);
    setIdempotencyKey(crypto.randomUUID());
  }

  async function handleConfirm() {
    setSubmitting(true);
    setError(null);
    const result = await submitBookingCancellation(
      bookingId,
      {
        reasonDetail: reasonDetail.trim() || undefined,
        confirmed: needsConfirmation && confirmed,
        participantIds: mode === 'partial' ? selected : undefined,
      },
      idempotencyKey,
    );
    setSubmitting(false);
    if (result.ok) onCancelled(result.data);
    else setError(m.errors[result.errorCode] ?? m.failed);
  }

  return (
    <div role="dialog" aria-modal="true" aria-labelledby="booking-cancel-title" className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <div className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-2xl bg-white p-6 shadow-xl">
        <h2 id="booking-cancel-title" className="text-lg font-bold text-slate-900">
          {m.title}
        </h2>

        {loading ? (
          <p className="mt-4 text-sm text-slate-500">{m.loading}</p>
        ) : null}

        {basePreview ? (
          <div className="mt-4 space-y-3 text-sm text-slate-800">
            <p className="font-semibold">{basePreview.tourTitle}</p>

            {partialAvailable ? (
              <div role="radiogroup" aria-label={m.title} className="grid grid-cols-2 gap-2">
                {(['full', 'partial'] as const).map((option) => (
                  <button
                    key={option}
                    type="button"
                    role="radio"
                    aria-checked={mode === option}
                    onClick={() => switchMode(option)}
                    className={`rounded-xl border px-3 py-2 text-xs font-semibold ${
                      mode === option
                        ? 'border-rose-700 bg-rose-50 text-rose-800'
                        : 'border-slate-200 text-slate-600'
                    }`}
                  >
                    {option === 'full' ? m.modeFull : m.modePartial}
                  </button>
                ))}
              </div>
            ) : null}

            {mode === 'partial' ? (
              <fieldset className="space-y-2 rounded-xl border border-slate-200 p-3">
                <legend className="px-1 text-xs font-semibold text-slate-600">{m.pickParticipants}</legend>
                {activeParticipants.map((participant) => (
                  <label key={participant.participantId} className="flex items-center justify-between gap-2 text-sm">
                    <span className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        checked={selected.includes(participant.participantId)}
                        onChange={() => toggleParticipant(participant.participantId)}
                      />
                      <span>
                        {participant.fullName}{' '}
                        <span className="text-xs text-slate-500">
                          ({m.participantTypes[participant.participantType] ?? participant.participantType})
                        </span>
                      </span>
                    </span>
                    <span className="text-xs text-slate-500">{formatVnd(participant.paidShare)}</span>
                  </label>
                ))}
                {cancelledParticipants.map((participant) => (
                  <p key={participant.participantId} className="text-xs text-slate-400 line-through">
                    {participant.fullName} — {m.cancelledParticipant}
                  </p>
                ))}
                <p className="text-xs text-slate-500">{m.pickHint}</p>
                {selected.length === 0 ? <p className="text-xs text-amber-700">{m.pickAtLeastOne}</p> : null}
                {selectionCoversAll && selected.length > 0 ? (
                  <p className="text-xs text-amber-700">{m.keepAtLeastOne}</p>
                ) : null}
              </fieldset>
            ) : null}

            {preview ? (
              <>
                {mode === 'partial' && preview.refundBaseAmount !== undefined ? (
                  <dl className="grid grid-cols-2 gap-1 text-xs text-slate-600">
                    <dt>{m.shareLabel}</dt>
                    <dd className="text-right font-semibold">{formatVnd(preview.refundBaseAmount)}</dd>
                    {preview.refundPercent !== null && preview.refundPercent !== undefined ? (
                      <>
                        <dt>{m.percentLabel}</dt>
                        <dd className="text-right font-semibold">{preview.refundPercent}%</dd>
                      </>
                    ) : null}
                  </dl>
                ) : null}
                <div>
                  <span className="text-slate-500">{m.refundLabel}: </span>
                  <span data-testid="cancel-refund-amount" className="font-bold">
                    {preview.estimatedRefundAmount > 0 ? formatVnd(preview.estimatedRefundAmount) : m.noRefund}
                  </span>
                  {preview.estimatedRefundAmount > 0 ? (
                    <p className="text-xs text-amber-700">{m.refundPending}</p>
                  ) : null}
                </div>

                {preview.blockingReason ? (
                  <p className="rounded-lg bg-rose-50 p-3 text-rose-800">{preview.blockingReason}</p>
                ) : null}

                {needsConfirmation ? (
                  <label className="flex items-start gap-2 text-xs">
                    <input
                      type="checkbox"
                      checked={confirmed}
                      onChange={(event) => setConfirmed(event.target.checked)}
                      className="mt-0.5"
                    />
                    <span>{m.confirmLabel}</span>
                  </label>
                ) : null}
              </>
            ) : null}

            <label className="block text-xs text-slate-600">
              {m.reasonLabel}
              <textarea
                value={reasonDetail}
                onChange={(event) => setReasonDetail(event.target.value)}
                rows={2}
                className="mt-1 w-full rounded-lg border border-slate-200 p-2 text-sm"
              />
            </label>
          </div>
        ) : null}

        {error ? (
          <p role="alert" className="mt-4 rounded-lg bg-rose-50 p-3 text-sm text-rose-800">
            {error}
          </p>
        ) : null}

        <div className="mt-6 flex justify-end gap-3">
          <button type="button" onClick={onClose} className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-700">
            {m.close}
          </button>
          <button
            type="button"
            disabled={!canConfirm}
            onClick={handleConfirm}
            className="rounded-xl bg-rose-700 px-4 py-2 text-sm font-semibold text-white disabled:opacity-40"
          >
            {mode === 'partial' ? m.partialConfirm : m.confirm}
          </button>
        </div>
      </div>
    </div>
  );
}
