export interface ServiceBookingRefreshEvent {
  bookingId?: number;
  source: 'notification-click' | 'notification-realtime' | 'manual' | 'tab-return';
}

type Listener = (event: ServiceBookingRefreshEvent) => void;

const listeners = new Set<Listener>();

/**
 * Broadcasts a refresh hint to mounted service booking views (Traveler requests, Provider W104,
 * ServiceOps, ServiceChanges). Hints only trigger authorized HTTP refetches; payloads are never truth.
 */
export function notifyServiceBookingRefresh(
  bookingId?: number,
  source: ServiceBookingRefreshEvent['source'] = 'manual',
): void {
  const event: ServiceBookingRefreshEvent = { bookingId, source };
  for (const listener of [...listeners]) {
    listener(event);
  }
}

/** Subscribes to service booking refresh hints; returns an unsubscribe callback. */
export function subscribeServiceBookingRefresh(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/**
 * Triggers an authorized refresh when the user leaves this tab/window and switches back
 * (e.g., switching between Provider and Traveler windows during live operations).
 */
export function subscribeTabReturnRefresh(onReturn: () => void, minIntervalMs = 2000): () => void {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return () => undefined;
  }

  let leftPage = false;
  let lastFiredAt = 0;

  const triggerIfReturning = () => {
    if (!leftPage || document.visibilityState === 'hidden') return;
    leftPage = false;
    const now = Date.now();
    if (now - lastFiredAt < minIntervalMs) return;
    lastFiredAt = now;
    onReturn();
  };

  const handleBlur = () => {
    leftPage = true;
  };

  const handleVisibilityChange = () => {
    if (document.visibilityState === 'hidden') {
      leftPage = true;
      return;
    }
    triggerIfReturning();
  };

  window.addEventListener('blur', handleBlur);
  window.addEventListener('focus', triggerIfReturning);
  document.addEventListener('visibilitychange', handleVisibilityChange);

  return () => {
    window.removeEventListener('blur', handleBlur);
    window.removeEventListener('focus', triggerIfReturning);
    document.removeEventListener('visibilitychange', handleVisibilityChange);
  };
}
