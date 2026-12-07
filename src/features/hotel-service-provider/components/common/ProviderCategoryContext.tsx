'use client';

import React, { createContext, useContext, type ReactNode } from 'react';

const ProviderCategoryContext = createContext<string | undefined>(undefined);

/** Carries the signed-in provider's category (e.g. `Hotel`) to workspace screens. */
export function ProviderCategoryProvider({
  category,
  children,
}: {
  category?: string;
  children: ReactNode;
}) {
  return <ProviderCategoryContext.Provider value={category}>{children}</ProviderCategoryContext.Provider>;
}

export function useProviderCategory(): string | undefined {
  return useContext(ProviderCategoryContext);
}

export function isHotelProviderCategory(category?: string): boolean {
  return category === 'Hotel';
}
