import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  DA_NANG_BBOX,
  searchSelectablePois,
  searchSelectablePoisPage,
  suggestAddresses,
} from '../services/placeSearchApi';

vi.mock('@/lib/mapboxToken', () => ({ getMapboxPublicToken: () => 'pk.test' }));

describe('searchSelectablePois', () => {
  beforeEach(() => {
    global.fetch = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ items: [] }) });
  });

  it('asks the API to leave restaurants out for must-see places (Review 2, D2)', async () => {
    await searchSelectablePois({ query: 'bảo tàng', excludeFoodAndDrink: true });

    const url = String(vi.mocked(global.fetch).mock.calls[0][0]);
    expect(new URL(url, 'http://localhost').searchParams.get('excludeFoodAndDrink')).toBe('true');
  });

  it('does not send the flag otherwise', async () => {
    await searchSelectablePois({ query: 'bảo tàng' });

    const url = String(vi.mocked(global.fetch).mock.calls[0][0]);
    expect(new URL(url, 'http://localhost').searchParams.has('excludeFoodAndDrink')).toBe(false);
  });

  it('sends coordinates without radiusKm for general search so results are sorted nearest-first without limit', async () => {
    await searchSelectablePois({
      query: 'Bà Nà',
      near: { latitude: 16.06, longitude: 108.22 },
      radiusKm: null,
    });

    const params = new URL(String(vi.mocked(global.fetch).mock.calls[0][0]), 'http://localhost').searchParams;
    expect(params.get('latitude')).toBe('16.06');
    expect(params.get('longitude')).toBe('108.22');
    expect(params.has('radiusKm')).toBe(false);
  });

  it('sends favoritesOnly=true with coordinates and without radiusKm, and parses hiddenFavoriteCount', async () => {
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        items: [
          {
            id: 101,
            name: 'Bà Nà',
            categoryName: 'Theme park',
            address: 'Hòa Vang',
            latitude: 15.9977,
            longitude: 107.9881,
          },
        ],
        totalCount: 1,
        hiddenFavoriteCount: 2,
      }),
    });

    const result = await searchSelectablePoisPage({
      near: { latitude: 16.06, longitude: 108.22 },
      favoritesOnly: true,
      page: 2,
      pageSize: 20,
      excludeAccommodation: true,
    });

    const params = new URL(String(vi.mocked(global.fetch).mock.calls[0][0]), 'http://localhost').searchParams;
    expect(params.get('favoritesOnly')).toBe('true');
    expect(params.get('latitude')).toBe('16.06');
    expect(params.get('longitude')).toBe('108.22');
    expect(params.has('radiusKm')).toBe(false);
    expect(params.get('page')).toBe('2');
    expect(params.get('pageSize')).toBe('20');
    expect(params.get('excludeAccommodation')).toBe('true');
    expect(result.hiddenFavoriteCount).toBe(2);
    expect(result.totalCount).toBe(1);
    expect(result.items).toHaveLength(1);
  });
});

describe('trip date and Đà Nẵng bounds (DN-01, DN-04)', () => {
  beforeEach(() => {
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ items: [], suggestions: [] }),
    });
  });

  const sentParams = () =>
    new URL(String(vi.mocked(global.fetch).mock.calls[0][0]), 'http://localhost').searchParams;

  it('asks for the opening hours of the visit day', async () => {
    await searchSelectablePois({ query: 'bảo tàng', visitDate: '2026-12-28' });

    expect(sentParams().get('visitDate')).toBe('2026-12-28');
  });

  it('sends no visit day when none is given', async () => {
    await searchSelectablePois({ query: 'bảo tàng' });

    expect(sentParams().has('visitDate')).toBe(false);
  });

  it('keeps address suggestions inside Đà Nẵng when bounds are given', async () => {
    await suggestAddresses('Hòa Bắc', 'session', null, DA_NANG_BBOX);

    expect(sentParams().get('bbox')).toBe(DA_NANG_BBOX.join(','));
  });

  it('searches the whole country without bounds (weather search)', async () => {
    await suggestAddresses('Huế', 'session');

    expect(sentParams().has('bbox')).toBe(false);
    expect(sentParams().get('country')).toBe('vn');
  });
});
