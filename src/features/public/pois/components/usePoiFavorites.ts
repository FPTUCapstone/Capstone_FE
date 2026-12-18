'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ROUTES } from '@/lib/routes';
import { withReturnUrl } from '@/features/auth/routing/returnUrl';
import { getPoiFavoriteIds, setPoiFavorite } from '../services/poiFavoriteApi';

export interface PoiFavorites {
  isFavorite: (id: number) => boolean;
  toggleFavorite: (id: number) => void;
  favoriteError: string | null;
}

export function usePoiFavorites(
  ids: number[],
  accessToken?: string,
  onSaved?: (id: number, isFavorite: boolean) => void,
  allSaved = false,
): PoiFavorites {
  const router = useRouter();
  const [values, setValues] = useState<Record<number, boolean>>({});
  const [favoriteError, setFavoriteError] = useState<string | null>(null);
  const touched = useRef(new Set<number>());
  const saving = useRef(new Set<number>());
  const current = useRef(values);
  const activeToken = useRef(accessToken);
  useEffect(() => { activeToken.current = accessToken; }, [accessToken]);
  const update = useCallback((id: number, value: boolean) => {
    current.current = { ...current.current, [id]: value };
    setValues(current.current);
  }, []);
  const key = [...new Set(ids)].sort((a, b) => a - b).join(',');
  useEffect(() => {
    touched.current.clear();
    saving.current.clear();
    current.current = {};
    let cancelled = false;
    queueMicrotask(() => {
      if (!cancelled) {
        setValues({});
        setFavoriteError(null);
      }
    });
    return () => { cancelled = true; };
  }, [accessToken, allSaved]);
  useEffect(() => {
    if (!accessToken || !key || allSaved) return;
    const controller = new AbortController();
    const requested = key.split(',').map(Number);
    getPoiFavoriteIds(requested, { accessToken, signal: controller.signal }).then((found) => {
      if (controller.signal.aborted) return;
      const foundSet = new Set(found);
      requested.forEach((id) => {
        if (!touched.current.has(id)) update(id, foundSet.has(id));
      });
    }).catch(() => {});
    return () => controller.abort();
  }, [key, accessToken, allSaved, update]);
  const toggleFavorite = useCallback((id: number) => {
    if (!accessToken) {
      const returnTarget = typeof window !== 'undefined' && window.location.pathname && window.location.pathname !== '/'
        ? `${window.location.pathname}${window.location.search}`
        : undefined;
      router.push(withReturnUrl(ROUTES.signIn, returnTarget));
      return;
    }
    if (saving.current.has(id)) return;
    const previous = current.current[id] ?? allSaved;
    touched.current.add(id);
    saving.current.add(id);
    update(id, !previous);
    setFavoriteError(null);
    void setPoiFavorite(id, !previous, { accessToken }).then((result) => {
      if (activeToken.current === accessToken) {
        update(id, result.isFavorite);
        onSaved?.(id, result.isFavorite);
      }
    }).catch(() => {
      if (activeToken.current !== accessToken) return;
      update(id, previous);
      setFavoriteError('Chưa lưu được yêu thích. Vui lòng thử lại.');
    }).finally(() => {
      if (activeToken.current === accessToken) saving.current.delete(id);
    });
  }, [accessToken, router, update, allSaved, onSaved]);
  return { isFavorite: (id) => values[id] ?? allSaved, toggleFavorite, favoriteError };
}
