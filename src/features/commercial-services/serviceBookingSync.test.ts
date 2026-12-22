import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  notifyServiceBookingRefresh,
  subscribeServiceBookingRefresh,
  subscribeTabReturnRefresh,
} from './serviceBookingSync';

afterEach(() => {
  vi.useRealTimers();
});

describe('serviceBookingSync', () => {
  it('delivers booking refresh hints to active subscribers and stops after unsubscribe', () => {
    const first = vi.fn();
    const second = vi.fn();
    const offFirst = subscribeServiceBookingRefresh(first);
    const offSecond = subscribeServiceBookingRefresh(second);

    notifyServiceBookingRefresh(240, 'notification-realtime');
    expect(first).toHaveBeenCalledWith({ bookingId: 240, source: 'notification-realtime' });
    expect(second).toHaveBeenCalledWith({ bookingId: 240, source: 'notification-realtime' });

    offFirst();
    notifyServiceBookingRefresh(undefined, 'manual');
    expect(first).toHaveBeenCalledTimes(1);
    expect(second).toHaveBeenLastCalledWith({ bookingId: undefined, source: 'manual' });
    offSecond();
  });

  it('fires tab-return refresh only after the window loses focus and returns, throttled by minIntervalMs', () => {
    vi.useFakeTimers();
    const onReturn = vi.fn();
    const off = subscribeTabReturnRefresh(onReturn, 2000);

    // Focusing without prior blur does nothing.
    window.dispatchEvent(new Event('focus'));
    expect(onReturn).not.toHaveBeenCalled();

    // Blur then focus after interval triggers refresh.
    window.dispatchEvent(new Event('blur'));
    vi.advanceTimersByTime(2500);
    window.dispatchEvent(new Event('focus'));
    expect(onReturn).toHaveBeenCalledTimes(1);

    // Immediate second blur/focus inside throttle window is skipped.
    window.dispatchEvent(new Event('blur'));
    vi.advanceTimersByTime(500);
    window.dispatchEvent(new Event('focus'));
    expect(onReturn).toHaveBeenCalledTimes(1);

    // After throttle window passes, fires again.
    window.dispatchEvent(new Event('blur'));
    vi.advanceTimersByTime(2500);
    window.dispatchEvent(new Event('focus'));
    expect(onReturn).toHaveBeenCalledTimes(2);

    off();
  });
});
