'use client';

import { useCallback, useState } from 'react';

import { MAX_COMPARE } from './compareHelpers';

export interface CompareSelection<T> {
  /** The chosen items, in the order they were chosen. */
  items: T[];
  count: number;
  isFull: boolean;
  isSelected: (id: string) => boolean;
  /** Adds the item, or removes it when it is already chosen. Adding past the limit is ignored. */
  toggle: (id: string, item: T) => void;
  clear: () => void;
}

/**
 * Which items a Traveler has ticked for comparison. The full item is kept (not only its id) so a choice
 * survives paging or a refreshed list.
 */
export function useCompareSelection<T>(max: number = MAX_COMPARE): CompareSelection<T> {
  const [chosen, setChosen] = useState<Array<{ id: string; item: T }>>([]);

  const toggle = useCallback(
    (id: string, item: T) => {
      setChosen((current) => {
        if (current.some((entry) => entry.id === id)) {
          return current.filter((entry) => entry.id !== id);
        }
        return current.length >= max ? current : [...current, { id, item }];
      });
    },
    [max],
  );

  const clear = useCallback(() => setChosen([]), []);
  const isSelected = useCallback((id: string) => chosen.some((entry) => entry.id === id), [chosen]);

  return {
    items: chosen.map((entry) => entry.item),
    count: chosen.length,
    isFull: chosen.length >= max,
    isSelected,
    toggle,
    clear,
  };
}
