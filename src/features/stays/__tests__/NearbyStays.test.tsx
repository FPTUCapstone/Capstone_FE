import React from 'react';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { StayCatalog } from '../TravelerStays';
import * as stayApi from '../stayApi';

vi.mock('@/features/auth/session/useAuthContext', () => ({ useAuthContext: () => null }));

function stay(poiId: number, name: string, latitude: number, longitude: number, acceptingRequests = true): stayApi.StayFacility {
  return { poiId, name, address: null, latitude, longitude, description: null, published: true, acceptingRequests };
}

// The traveler stands in Đà Nẵng city centre.
const HERE = { latitude: 16.0544, longitude: 108.2022 };
const HUE = stay(1, 'Khách sạn Huế', 16.4637, 107.5909);
const HOI_AN = stay(2, 'Homestay Hội An', 15.8801, 108.338);
const DA_NANG = stay(3, 'Khách sạn Sông Hàn', 16.06, 108.21);
const DA_NANG_CLOSED = stay(4, 'Căn hộ Mỹ Khê', 16.058, 108.245, false);

function mockGeolocation(result: 'grant' | 'deny') {
  const getCurrentPosition = vi.fn((ok: PositionCallback, fail?: PositionErrorCallback | null) => {
    if (result === 'grant') ok({ coords: HERE } as GeolocationPosition);
    else fail?.({ code: 1 } as GeolocationPositionError);
  });
  Object.defineProperty(navigator, 'geolocation', { value: { getCurrentPosition }, configurable: true });
}

describe('Stays near the traveler', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    cleanup();
  });

  it('suggests the nearest stays, sorts the catalog by distance and filters by radius', async () => {
    mockGeolocation('grant');
    vi.spyOn(stayApi, 'stayRequest').mockResolvedValue([HUE, HOI_AN, DA_NANG, DA_NANG_CLOSED]);
    render(<StayCatalog />);
    await screen.findByText('Đang hiển thị 4 cơ sở lưu trú');

    fireEvent.click(screen.getByRole('button', { name: 'Dùng vị trí của tôi' }));

    const suggestions = await screen.findByRole('list', { name: 'Nơi ở gần bạn' });
    const picks = within(suggestions).getAllByRole('listitem');
    // Accepting stays first, nearest first; Huế is ~80 km away and is not suggested.
    expect(picks.map((item) => within(item).getAllByRole('link')[0].textContent)).toEqual([
      'Khách sạn Sông Hàn',
      'Homestay Hội An',
      'Căn hộ Mỹ Khê',
    ]);

    expect(await screen.findByText('Đang hiển thị 4 cơ sở lưu trú, sắp xếp từ gần đến xa')).toBeDefined();
    const grid = screen.getByRole('list', { name: 'Danh sách cơ sở lưu trú' });
    const cards = within(grid).getAllByRole('listitem');
    expect(cards.map((card) => within(card).getByRole('heading').textContent)).toEqual([
      'Khách sạn Sông Hàn',
      'Căn hộ Mỹ Khê',
      'Homestay Hội An',
      'Khách sạn Huế',
    ]);
    expect(within(cards[0]).getByText(/^Cách bạn [\d,]+ (m|km)$/)).toBeDefined();

    const radius = screen.getByRole('group', { name: 'Lọc theo khoảng cách' });
    fireEvent.click(within(radius).getByRole('button', { name: 'Trong 5 km' }));
    expect(within(grid).getAllByRole('listitem')).toHaveLength(2);

    fireEvent.click(screen.getByRole('button', { name: 'Tắt vị trí' }));
    expect(screen.getByRole('button', { name: 'Dùng vị trí của tôi' })).toBeDefined();
    expect(screen.queryByRole('group', { name: 'Lọc theo khoảng cách' })).toBeNull();
  });

  it('explains a denied permission and keeps the normal catalog', async () => {
    mockGeolocation('deny');
    vi.spyOn(stayApi, 'stayRequest').mockResolvedValue([HUE, DA_NANG]);
    render(<StayCatalog />);
    await screen.findByText('Đang hiển thị 2 cơ sở lưu trú');

    fireEvent.click(screen.getByRole('button', { name: 'Dùng vị trí của tôi' }));

    expect(await screen.findByText(/Quyền vị trí đang tắt/)).toBeDefined();
    expect(screen.getByRole('button', { name: 'Thử lại' })).toBeDefined();
    expect(screen.queryByText(/Cách bạn/)).toBeNull();
    expect(screen.getByText('Đang hiển thị 2 cơ sở lưu trú')).toBeDefined();
  });
});
