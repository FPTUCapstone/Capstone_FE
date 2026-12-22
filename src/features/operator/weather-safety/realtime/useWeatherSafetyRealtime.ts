import { useEffect, useRef, useState, useCallback } from 'react';
import * as signalR from '@microsoft/signalr';
import type { WeatherSafetyReviewChanged } from '../types';
import { AuthStorage } from '@/features/auth/session/authSession';
import { getApiBase } from '@/lib/apiBase';

type HubState = 'Connected' | 'Reconnecting' | 'Disconnected';

interface HubSubscriber {
  onState: (state: HubState, reconnected: boolean) => void;
  onReviewChanged: (event: WeatherSafetyReviewChanged) => void;
}

// The workspace layout and the page inside it both listen, so they share one connection.
const subscribers = new Set<HubSubscriber>();
let hub: { connection: signalR.HubConnection; state: HubState | null } | null = null;

function getHubUrl(): string {
  if (process.env.NEXT_PUBLIC_SIGNALR_URL) return process.env.NEXT_PUBLIC_SIGNALR_URL;
  const api = getApiBase();
  const origin = /^https?:\/\//.test(api) ? new URL(api).origin : '';
  return `${origin}/hubs/operator-weather-safety`;
}

function openHub(): NonNullable<typeof hub> {
  const connection = new signalR.HubConnectionBuilder()
    .withUrl(getHubUrl(), {
      accessTokenFactory: () => AuthStorage.getAccessToken() || '',
      // The Web proxy does not carry WebSockets; the other hubs use long polling too.
      transport: signalR.HttpTransportType.LongPolling,
    })
    .configureLogging(signalR.LogLevel.None)
    .withAutomaticReconnect([0, 2000, 5000, 10000, 30000])
    .build();
  const opened: NonNullable<typeof hub> = { connection, state: null };

  const setState = (state: HubState, reconnected = false) => {
    // A connection nobody listens to any more must not affect its replacement.
    if (hub !== opened) return;
    opened.state = state;
    subscribers.forEach((subscriber) => subscriber.onState(state, reconnected));
  };

  connection.on('WeatherSafetyReviewChanged', (event: WeatherSafetyReviewChanged) => {
    if (hub !== opened) return;
    subscribers.forEach((subscriber) => subscriber.onReviewChanged(event));
  });
  connection.onreconnecting(() => setState('Reconnecting'));
  connection.onreconnected(() => setState('Connected', true));
  connection.onclose(() => setState('Disconnected'));
  connection.start().then(
    () => setState('Connected'),
    () => setState('Disconnected'),
  );
  return opened;
}

function subscribeToHub(subscriber: HubSubscriber): () => void {
  subscribers.add(subscriber);
  hub ??= openHub();
  if (hub.state) subscriber.onState(hub.state, false);

  return () => {
    subscribers.delete(subscriber);
    if (subscribers.size > 0 || !hub) return;
    const { connection } = hub;
    hub = null;
    void connection.stop().catch(() => undefined);
  };
}

export interface UseWeatherSafetyRealtimeOptions {
  onReviewChanged?: (event: WeatherSafetyReviewChanged) => void;
  onRefreshHint?: () => void;
  enabled?: boolean;
}

export function useWeatherSafetyRealtime({
  onReviewChanged,
  onRefreshHint,
  enabled = true,
}: UseWeatherSafetyRealtimeOptions = {}) {
  const [isConnected, setIsConnected] = useState<boolean>(false);
  const [connectionState, setConnectionState] = useState<string>('Disconnected');

  const debounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pollingIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const onRefreshHintRef = useRef(onRefreshHint);
  const onReviewChangedRef = useRef(onReviewChanged);

  useEffect(() => {
    onRefreshHintRef.current = onRefreshHint;
    onReviewChangedRef.current = onReviewChanged;
  });

  const triggerRefresh = useCallback(() => {
    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
    }
    debounceTimerRef.current = setTimeout(() => {
      onRefreshHintRef.current?.();
    }, 250);
  }, []);

  const startPolling = useCallback(() => {
    if (pollingIntervalRef.current) return;
    pollingIntervalRef.current = setInterval(() => {
      onRefreshHintRef.current?.();
    }, 30000);
  }, []);

  const stopPolling = useCallback(() => {
    if (pollingIntervalRef.current) {
      clearInterval(pollingIntervalRef.current);
      pollingIntervalRef.current = null;
    }
  }, []);

  useEffect(() => {
    if (!enabled || typeof window === 'undefined') {
      return;
    }

    const unsubscribe = subscribeToHub({
      onState: (state, reconnected) => {
        setIsConnected(state === 'Connected');
        setConnectionState(state);
        if (state === 'Connected') stopPolling();
        else startPolling();
        if (reconnected) triggerRefresh();
      },
      onReviewChanged: (event) => {
        onReviewChangedRef.current?.(event);
        triggerRefresh();
      },
    });

    const handleOnline = () => {
      onRefreshHintRef.current?.();
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        onRefreshHintRef.current?.();
      }
    };

    window.addEventListener('online', handleOnline);
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      unsubscribe();
      window.removeEventListener('online', handleOnline);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      stopPolling();
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
      }
    };
  }, [enabled, startPolling, stopPolling, triggerRefresh]);

  return {
    isConnected,
    connectionState,
  };
}
