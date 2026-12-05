'use client';

import { useSyncExternalStore } from 'react';
import { AuthStorage, type WebAuthContext } from './authSession';

const subscribe = (onChange: () => void) => AuthStorage.subscribe(onChange);
const getSnapshot = (): WebAuthContext | null => AuthStorage.getContext();
const getServerSnapshot = (): WebAuthContext | null => null;

/**
 * Passively reads the live AuthStorage context populated by WebSessionProvider
 * without initiating a network restore on its own.
 */
export function useAuthContext(): WebAuthContext | null {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}
