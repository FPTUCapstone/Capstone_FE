import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useWeatherSafetyRealtime } from '../useWeatherSafetyRealtime';
import * as signalR from '@microsoft/signalr';

describe('useWeatherSafetyRealtime', () => {
  let mockConnection: {
    start: ReturnType<typeof vi.fn>;
    stop: ReturnType<typeof vi.fn>;
    on: ReturnType<typeof vi.fn>;
    off: ReturnType<typeof vi.fn>;
    onclose: ReturnType<typeof vi.fn>;
    onreconnecting: ReturnType<typeof vi.fn>;
    onreconnected: ReturnType<typeof vi.fn>;
    state: signalR.HubConnectionState;
  };
  let eventHandlers: Record<string, (event: unknown) => void>;
  let withUrl: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    vi.useFakeTimers();
    eventHandlers = {};
    withUrl = vi.fn().mockReturnThis();

    mockConnection = {
      start: vi.fn().mockResolvedValue(undefined),
      stop: vi.fn().mockResolvedValue(undefined),
      on: vi.fn((eventName: string, handler: (event: unknown) => void) => {
        eventHandlers[eventName] = handler;
      }),
      off: vi.fn(),
      onclose: vi.fn(),
      onreconnecting: vi.fn(),
      onreconnected: vi.fn(),
      state: signalR.HubConnectionState.Connected,
    };

    vi.spyOn(signalR, 'HubConnectionBuilder').mockImplementation(function () {
      return {
        withUrl,
        configureLogging: vi.fn().mockReturnThis(),
        withAutomaticReconnect: vi.fn().mockReturnThis(),
        build: vi.fn().mockReturnValue(mockConnection),
      } as unknown as signalR.HubConnectionBuilder;
    });
  });

  afterEach(() => {
    vi.clearAllTimers();
    vi.useRealTimers();
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
  });

  it.each([
    ['the same-origin proxy', '', '/api/v1', '/hubs/operator-weather-safety'],
    ['the configured API origin', '', 'https://api.test/api/v1', 'https://api.test/hubs/operator-weather-safety'],
    ['an explicit hub URL', 'https://web.test/hubs/operator-weather-safety', '/api/v1', 'https://web.test/hubs/operator-weather-safety'],
  ])('uses long polling through %s', (_name, signalRUrl, apiUrl, expectedUrl) => {
    vi.stubEnv('NEXT_PUBLIC_SIGNALR_URL', signalRUrl);
    vi.stubEnv('NEXT_PUBLIC_API_URL', apiUrl);

    renderHook(() => useWeatherSafetyRealtime());

    expect(withUrl).toHaveBeenCalledWith(
      expectedUrl,
      expect.objectContaining({ transport: signalR.HttpTransportType.LongPolling }),
    );
  });

  it('stays on the web origin in production when no API URL is configured', () => {
    vi.stubEnv('NEXT_PUBLIC_SIGNALR_URL', '');
    vi.stubEnv('NEXT_PUBLIC_API_URL', '');
    vi.stubEnv('NODE_ENV', 'production');

    renderHook(() => useWeatherSafetyRealtime());

    expect(withUrl.mock.calls[0][0]).toBe('/hubs/operator-weather-safety');
  });

  it('shares one connection between the layout and the page', async () => {
    const layoutRefresh = vi.fn();
    const pageRefresh = vi.fn();
    const layout = renderHook(() => useWeatherSafetyRealtime({ onRefreshHint: layoutRefresh }));
    await act(async () => {
      await Promise.resolve();
    });
    const page = renderHook(() => useWeatherSafetyRealtime({ onRefreshHint: pageRefresh }));

    expect(mockConnection.start).toHaveBeenCalledTimes(1);
    expect(page.result.current.isConnected).toBe(true);

    act(() => {
      eventHandlers['WeatherSafetyReviewChanged']({ reviewId: 1 });
      vi.advanceTimersByTime(300);
    });
    expect(layoutRefresh).toHaveBeenCalledTimes(1);
    expect(pageRefresh).toHaveBeenCalledTimes(1);

    page.unmount();
    expect(mockConnection.stop).not.toHaveBeenCalled();
    layout.unmount();
    expect(mockConnection.stop).toHaveBeenCalledTimes(1);

    renderHook(() => useWeatherSafetyRealtime());
    expect(mockConnection.start).toHaveBeenCalledTimes(2);
  });

  it('polls for a page that joins after the shared connection has failed', async () => {
    mockConnection.start.mockRejectedValueOnce(new Error('Connection failed'));
    renderHook(() => useWeatherSafetyRealtime());
    await act(async () => {
      await Promise.resolve();
    });

    const pageRefresh = vi.fn();
    renderHook(() => useWeatherSafetyRealtime({ onRefreshHint: pageRefresh }));
    act(() => {
      vi.advanceTimersByTime(30000);
    });

    expect(pageRefresh).toHaveBeenCalledTimes(1);
  });

  it('does not start polling when the connection closes after unmount', async () => {
    const onRefreshHint = vi.fn();
    const { unmount } = renderHook(() => useWeatherSafetyRealtime({ onRefreshHint }));
    await act(async () => {
      await Promise.resolve();
    });
    const onClose = mockConnection.onclose.mock.calls[0][0] as () => void;

    unmount();
    act(() => onClose());
    act(() => {
      vi.advanceTimersByTime(60000);
    });

    expect(onRefreshHint).not.toHaveBeenCalled();
  });

  it('connects to hub and registers WeatherSafetyReviewChanged event', async () => {
    const onRefreshHint = vi.fn();
    const { result } = renderHook(() =>
      useWeatherSafetyRealtime({ onRefreshHint, enabled: true })
    );

    await act(async () => {
      await Promise.resolve();
    });

    expect(mockConnection.start).toHaveBeenCalled();
    expect(mockConnection.on).toHaveBeenCalledWith('WeatherSafetyReviewChanged', expect.any(Function));
    expect(result.current.isConnected).toBe(true);
  });

  it('coalesces rapid burst events into a single refresh call', async () => {
    const onRefreshHint = vi.fn();
    renderHook(() => useWeatherSafetyRealtime({ onRefreshHint, enabled: true }));

    await act(async () => {
      await Promise.resolve();
    });

    const handler = eventHandlers['WeatherSafetyReviewChanged'];
    expect(handler).toBeDefined();

    // Fire 3 events within 50ms
    act(() => {
      handler({ reviewId: 1, tourScheduleId: 10, changeType: 'StatusChanged', occurredAtUtc: '2026-11-03T00:00:00Z' });
      handler({ reviewId: 2, tourScheduleId: 20, changeType: 'StatusChanged', occurredAtUtc: '2026-11-03T00:00:01Z' });
      handler({ reviewId: 3, tourScheduleId: 30, changeType: 'StatusChanged', occurredAtUtc: '2026-11-03T00:00:02Z' });
    });

    // Advance debounce timer (300ms)
    act(() => {
      vi.advanceTimersByTime(300);
    });

    expect(onRefreshHint).toHaveBeenCalledTimes(1);
  });

  it('falls back to 30-second polling when disconnected', async () => {
    const onRefreshHint = vi.fn();
    mockConnection.start.mockRejectedValueOnce(new Error('Connection failed'));

    const { result } = renderHook(() =>
      useWeatherSafetyRealtime({ onRefreshHint, enabled: true })
    );

    await act(async () => {
      await Promise.resolve();
    });

    expect(result.current.isConnected).toBe(false);

    // Initial failure triggers polling interval of 30 seconds
    act(() => {
      vi.advanceTimersByTime(30000);
    });

    expect(onRefreshHint).toHaveBeenCalledTimes(1);

    act(() => {
      vi.advanceTimersByTime(30000);
    });

    expect(onRefreshHint).toHaveBeenCalledTimes(2);
  });

  it('refreshes immediately when tab becomes visible or online event fires', async () => {
    const onRefreshHint = vi.fn();
    renderHook(() => useWeatherSafetyRealtime({ onRefreshHint, enabled: true }));

    await act(async () => {
      await Promise.resolve();
    });

    // Trigger online event
    act(() => {
      window.dispatchEvent(new Event('online'));
    });

    expect(onRefreshHint).toHaveBeenCalledTimes(1);
  });
});
