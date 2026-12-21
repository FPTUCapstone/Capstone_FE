import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { PoiDetailPage } from './PoiDetailPage';

vi.mock('next/navigation', () => ({ useRouter: () => ({ back: vi.fn(), push: vi.fn() }) }));
vi.mock('../services/poiApi', () => ({ fetchPoiDetail: vi.fn(), fetchPois: vi.fn(async () => ({ items: [] })) }));
vi.mock('../services/poiFavoriteApi', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../services/poiFavoriteApi')>()),
  getPoiFavorite: vi.fn(async () => ({ poiId: 356, isFavorite: false })),
  setPoiFavorite: vi.fn(),
}));
vi.mock('@/features/public/weather/services/weatherForecastApi', () => ({
  getWeatherForecast: vi.fn(async () => ({ current: { temperatureC: 25 } })),
}));
vi.mock('./TripadvisorReviews', () => ({ TripadvisorReviews: () => null }));
vi.mock('./PoiNearby', () => ({ PoiNearby: () => null }));
vi.mock('./PoiRelated', () => ({ PoiRelated: () => null }));
vi.mock('./PoiFeedback', () => ({ PoiFeedback: () => null }));
vi.mock('./AddPoiToItinerary', () => ({ AddPoiToItinerary: () => null }));

const session = vi.hoisted(() => ({ status: 'unauthenticated' as string, role: null as string | null }));
vi.mock('@/features/auth/session/useWebSession', () => ({
  useWebSession: () => ({
    status: session.status,
    context: session.role ? { userId: 1, role: session.role, accessToken: 't' } : null,
  }),
}));

// The map view is covered by its own tests; here it only records what the page hands it.
const mapProps = vi.hoisted(() => ({ current: null as null | Record<string, unknown> }));
vi.mock('./PoiDetailMapboxView', () => ({
  PoiDetailMapboxView: (props: Record<string, unknown>) => {
    mapProps.current = props;
    return null;
  },
}));

const chuaCau = {
  id: 356,
  name: 'Chùa Cầu',
  description: 'Biểu tượng của phố cổ Hội An.',
  status: 'Active' as const,
  categoryId: 74,
  categoryName: 'Di tích lịch sử',
  latitude: 15.877,
  longitude: 108.3277,
  address: 'Đường Nguyễn Thị Minh Khai, Phường Minh An, Hội An, Quảng Nam',
  indoorOutdoor: 'Outdoor' as const,
  averageVisitDurationMinutes: 30,
  hasShelter: false,
  scenicScore: null,
  photoRating: null,
  averageRating: 4.8,
  reviewCount: 5,
  isOpenNow: true,
  openingHours: [],
  photos: [],
  tags: [],
  createdAtUtc: '2026-09-09T11:20:00Z',
  updatedAtUtc: '2026-12-20T13:01:28Z',
  estimatedVisitCost: 80000 as number | null,
  costKind: 'AdmissionTicket' as 'AdmissionTicket' | 'AverageSpend' | null,
};

function signIn(role: string | null, status = role ? 'authenticated' : 'unauthenticated') {
  session.role = role;
  session.status = status;
}

describe('PoiDetailPage distance to the POI (no live guidance)', () => {
  beforeEach(() => {
    window.history.replaceState(null, '', '/pois/356');
    mapProps.current = null;
    signIn(null);
  });
  afterEach(() => {
    cleanup();
  });

  it.each([
    ['a guest', null],
    ['a Traveler', 'Traveler'],
    ['a Tour Operator', 'TourOperator'],
  ])('gives %s the distance on the map and no guidance, even from an old ?navigate=1 link', (_label, role) => {
    signIn(role);
    window.history.replaceState(null, '', '/pois/356?navigate=1');

    render(<PoiDetailPage id="356" initialDetail={chuaCau} />);

    expect(screen.getByRole('button', { name: 'Xem khoảng cách' })).toBeTruthy();
    expect(mapProps.current).toMatchObject({ autoPreview: true, latitude: 15.877, longitude: 108.3277 });
    expect(mapProps.current).not.toHaveProperty('navigation');
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.queryByText(/dẫn đường/i)).toBeNull();
  });

  it('no longer warns about the old-town vehicle hours next to the address', () => {
    render(<PoiDetailPage id="356" initialDetail={chuaCau} />);

    expect(screen.queryByText(/hạn chế xe máy và ô tô/)).toBeNull();
    expect(mapProps.current).not.toHaveProperty('pedestrianZone');
  });
});
