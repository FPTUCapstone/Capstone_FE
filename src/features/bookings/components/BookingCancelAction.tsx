'use client';

import { useState } from 'react';

import type { TicketStatus } from '../types/ticket';
import type { BookingCancellationResponse } from '../services/cancellationApi';
import { BookingCancelDialog } from './BookingCancelDialog';
import { cancellationMessages as m } from './cancellationMessages';

const CANCELLABLE_TICKET_STATUSES: readonly TicketStatus[] = ['NotYetActive', 'Valid'];

interface BookingCancelActionProps {
  bookingId: string;
  ticketStatus: TicketStatus;
  variant?: 'default' | 'outline';
  onCancelled?: (result: BookingCancellationResponse, message: string) => void;
}

export function BookingCancelAction({
  bookingId,
  ticketStatus,
  variant = 'default',
  onCancelled,
}: BookingCancelActionProps) {
  const [open, setOpen] = useState(false);
  const [cancelled, setCancelled] = useState(false);
  const [cancelledMessage, setCancelledMessage] = useState<string>(m.cancelled);
  const [partialMessage, setPartialMessage] = useState<string | null>(null);

  if (!CANCELLABLE_TICKET_STATUSES.includes(ticketStatus)) return null;

  return (
    <div>
      {cancelled ? (
        <p role="status" className="text-sm font-semibold text-slate-700">
          {cancelledMessage}
        </p>
      ) : (
        <>
        {partialMessage ? (
          <p role="status" className="mb-2 text-sm font-semibold text-slate-700">
            {partialMessage}
          </p>
        ) : null}
        <button
          type="button"
          onClick={() => setOpen(true)}
          className={
            variant === 'outline'
              ? 'inline-flex h-9 cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-rose-200 bg-white px-4 text-xs font-bold text-rose-700 transition hover:border-rose-300 hover:bg-rose-50'
              : 'inline-flex items-center justify-center whitespace-nowrap rounded-xl bg-rose-700 px-6 py-3 text-xs font-bold text-white shadow-md transition hover:bg-rose-800'
          }
        >
          {variant === 'outline' ? (
            <span className="material-symbols-outlined text-base" aria-hidden="true">
              cancel
            </span>
          ) : null}
          <span>{m.title}</span>
        </button>
        </>
      )}
      {open ? (
        <BookingCancelDialog
          bookingId={bookingId}
          onClose={() => setOpen(false)}
          onCancelled={(result: BookingCancellationResponse) => {
            setOpen(false);
            const partialCount = result.cancelledParticipantIds?.length ?? 0;
            if (partialCount > 0) {
              // BR-158: the booking and its ticket stay valid for the remaining participants.
              const message = m.partialDone(partialCount, result.remainingQuantity ?? 0);
              setPartialMessage(message);
              onCancelled?.(result, message);
              return;
            }
            setCancelled(true);
            const message = result.refundStatus === 'Reconciliation'
                ? m.refundReconciliation
                : result.refundStatus === 'NotRequired'
                  ? m.refundNotRequired
                  : m.cancelled;
            setCancelledMessage(message);
            onCancelled?.(result, message);
          }}
        />
      ) : null}
    </div>
  );
}
