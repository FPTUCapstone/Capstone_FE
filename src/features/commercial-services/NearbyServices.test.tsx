import React from 'react';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { CommercialServicesCatalog } from './CommercialServicesCatalog';
import * as api from './commercialServiceApi';

vi.mock('@/features/auth/session/useAuthContext', () => ({ useAuthContext: () => null }));

const CATALOG_VEHICLE: api.CommercialServiceListItem = {
  id: 55,
  category: 'Vehicle',
  name: 'Honda Vision 2024',
  providerName: 'Thuê xe Minh Phát',
  description: 'Giao xe tận khách sạn',
  priceAmount: 130000,
  currencyCode: 'VND',
  priceUnit: 'PerDay',
  priceIncludesTax: true,
  refundableDepositAmount: null,
  capacity: 2,
  attributes: {},
  coverImageUrl: null,
  poiId: null,
  fulfilmentLocationLabel: 'Hải Châu, Đà Nẵng',
  lastUpdatedAtUtc: '2026-10-01T00:00:00Z',
};

const NEARBY_VEHICLE: api.NearbyCommercialService = {
  id: 71,
  category: 'Vehicle',
  name: 'Xe tay ga',
  providerName: 'Thuê xe Hội An',
  priceAmount: 150000,
  currencyCode: 'VND',
  priceUnit: 'PerDay',
  coverImageUrl: null,
  poiId: 5711,
  poiName: 'Điểm thuê xe Hội An',
  poiAddress: 'Trần Phú, Hội An',
  poiLatitude: 15.877,
  poiLongitude: 108.33,
  distanceKm: 0.33,
  bookingMode: 'Request',
  paymentPolicy: 'PayAtVenue',
  depositPercent: null,
};

function grantLocation() {
  const getCurrentPosition = vi.fn((ok: PositionCallback) =>
    ok({ coords: { latitude: 15.88, longitude: 108.33 } } as GeolocationPosition));
  Object.defineProperty(navigator, 'geolocation', { value: { getCurrentPosition }, configurable: true });
}

const page = <T,>(items: T[]) => ({ page: 1, pageSize: 12, totalCount: items.length, totalPages: 1, items });

describe('Travel services near the traveler', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    cleanup();
  });

  it('switches the vehicle list to /nearby with distances and radius chips, then back', async () => {
    grantLocation();
    const explore = vi.spyOn(api, 'exploreCommercialServices').mockResolvedValue(page([CATALOG_VEHICLE]));
    const nearby = vi.spyOn(api, 'getNearbyCommercialServices')
      .mockResolvedValue({ ...page([NEARBY_VEHICLE]), radiusKm: 5 });
    render(<CommercialServicesCatalog category="Vehicle" />);
    await screen.findByText('Honda Vision 2024');

    fireEvent.click(screen.getByRole('button', { name: 'Dùng vị trí của tôi' }));

    expect(await screen.findByText('Xe tay ga')).toBeDefined();
    expect(screen.queryByText('Honda Vision 2024')).toBeNull();
    expect(nearby).toHaveBeenLastCalledWith(expect.objectContaining({
      latitude: 15.88, longitude: 108.33, radiusKm: 5, category: 'Vehicle', page: 1,
    }));
    const card = within(screen.getByRole('list', { name: 'Danh sách dịch vụ' })).getAllByRole('listitem')[0];
    expect(within(card).getByText('Cách bạn 330 m')).toBeDefined();
    expect(within(card).getByText('Điểm thuê xe Hội An · Trần Phú, Hội An')).toBeDefined();
    expect(screen.getByText('Tìm thấy 1 phương tiện trong bán kính 5 km')).toBeDefined();

    const radius = screen.getByRole('group', { name: 'Lọc theo khoảng cách' });
    fireEvent.click(within(radius).getByRole('button', { name: 'Trong 20 km' }));
    await waitFor(() => expect(nearby).toHaveBeenLastCalledWith(expect.objectContaining({ radiusKm: 20 })));

    fireEvent.click(screen.getByRole('button', { name: 'Tắt vị trí' }));
    expect(await screen.findByText('Honda Vision 2024')).toBeDefined();
    expect(screen.queryByRole('group', { name: 'Lọc theo khoảng cách' })).toBeNull();
    expect(explore).toHaveBeenCalledTimes(2);
  });

  it('leaves nearby mode when the traveler searches by keyword', async () => {
    grantLocation();
    const explore = vi.spyOn(api, 'exploreCommercialServices').mockResolvedValue(page([CATALOG_VEHICLE]));
    vi.spyOn(api, 'getNearbyCommercialServices').mockResolvedValue({ ...page([NEARBY_VEHICLE]), radiusKm: 5 });
    render(<CommercialServicesCatalog category="Vehicle" />);
    await screen.findByText('Honda Vision 2024');
    fireEvent.click(screen.getByRole('button', { name: 'Dùng vị trí của tôi' }));
    await screen.findByText('Xe tay ga');

    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'Honda' } });
    fireEvent.submit(screen.getByRole('search'));

    expect(await screen.findByText('Honda Vision 2024')).toBeDefined();
    expect(explore).toHaveBeenLastCalledWith(expect.objectContaining({ search: 'Honda', page: 1 }));
    expect(screen.getByRole('button', { name: 'Dùng vị trí của tôi' })).toBeDefined();
  });
});
