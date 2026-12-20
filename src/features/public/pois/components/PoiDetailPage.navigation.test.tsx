import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { PoiDetailPage } from './PoiDetailPage';
import type { PoiNavigationAccess } from './PoiDirectionsPanel';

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

// The map view is covered by its own tests; here it only exposes what the page hands it.
const mapProps = vi.hoisted(() => ({ current: null as null | { navigation?: PoiNavigationAccess; autoPreview?: boolean; pedestrianZone?: unknown } }));
vi.mock('./PoiDetailMapboxView', () => ({
  PoiDetailMapboxView: (props: { navigation?: PoiNavigationAccess; autoPreview?: boolean; pedestrianZone?: unknown }) => {
    mapProps.current = props;
    const navigation = props.navigation;
    return navigation?.kind === 'start' ? (
      <button type="button" onClick={() => navigation.onStart('car')}>Bắt đầu dẫn đường</button>
    ) : navigation?.kind === 'sign-in' ? (
      <a href={navigation.href}>Bắt đầu dẫn đường</a>
    ) : null;
  },
}));
vi.mock('./PoiNavigationDialog', () => ({
  PoiNavigationDialog: (props: { initialMode?: string; name: string; onClose: () => void }) => (
    <div role="dialog" aria-label={`Dẫn đường đến ${props.name}`} data-mode={props.initialMode}>
      <button type="button" onClick={props.onClose}>Kết thúc</button>
    </div>
  ),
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

describe('PoiDetailPage live guidance', () => {
  const originalToken = process.env.NEXT_PUBLIC_MAPBOX_ACCESS_TOKEN;

  beforeEach(() => {
    process.env.NEXT_PUBLIC_MAPBOX_ACCESS_TOKEN = 'pk.test';
    window.history.replaceState(null, '', '/pois/356');
    mapProps.current = null;
    signIn(null);
  });
  afterEach(() => {
    cleanup();
    process.env.NEXT_PUBLIC_MAPBOX_ACCESS_TOKEN = originalToken;
  });

  it('lets a guest preview the route and sends them to sign in before guidance, coming back to it', () => {
    render(<PoiDetailPage id="356" initialDetail={chuaCau} />);

    expect(mapProps.current?.autoPreview).toBe(true);
    expect(screen.getByRole('link', { name: 'Bắt đầu dẫn đường' }).getAttribute('href')).toBe(
      '/sign-in?returnUrl=%2Fpois%2F356%3Fnavigate%3D1',
    );
  });

  it('opens guidance for a Traveler with the chosen mode and closes it through the browser history', () => {
    signIn('Traveler');
    const back = vi.spyOn(window.history, 'back').mockImplementation(() => {
      window.history.replaceState(null, '', '/pois/356');
      window.dispatchEvent(new PopStateEvent('popstate'));
    });
    render(<PoiDetailPage id="356" initialDetail={chuaCau} />);

    fireEvent.click(screen.getByRole('button', { name: 'Bắt đầu dẫn đường' }));

    expect(screen.getByRole('dialog', { name: 'Dẫn đường đến Chùa Cầu' }).getAttribute('data-mode')).toBe('car');
    expect(window.location.search).toBe('?navigate=1');

    fireEvent.click(screen.getByRole('button', { name: 'Kết thúc' }));

    expect(back).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('dialog')).toBeNull();
    back.mockRestore();
  });

  it('closes guidance when the browser Back button leaves ?navigate=1', () => {
    signIn('Traveler');
    render(<PoiDetailPage id="356" initialDetail={chuaCau} />);
    fireEvent.click(screen.getByRole('button', { name: 'Bắt đầu dẫn đường' }));

    act(() => {
      window.history.replaceState(null, '', '/pois/356');
      window.dispatchEvent(new PopStateEvent('popstate'));
    });

    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('opens guidance straight away for a Traveler returning from sign-in with ?navigate=1', () => {
    signIn('Traveler');
    window.history.replaceState(null, '', '/pois/356?navigate=1');
    render(<PoiDetailPage id="356" initialDetail={chuaCau} />);

    expect(screen.getByRole('dialog', { name: 'Dẫn đường đến Chùa Cầu' })).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Kết thúc' }));

    expect(window.location.search).toBe('');
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it.each([
    ['a guest', null, 'unauthenticated'],
    ['a Tour Operator', 'TourOperator', 'authenticated'],
    ['a restoring session', null, 'restoring'],
  ])('never opens guidance for %s, even with ?navigate=1', (_label, role, status) => {
    signIn(role, status);
    window.history.replaceState(null, '', '/pois/356?navigate=1');

    render(<PoiDetailPage id="356" initialDetail={chuaCau} />);

    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('gives other signed-in roles the route preview without guidance', () => {
    signIn('Staff');
    render(<PoiDetailPage id="356" initialDetail={chuaCau} />);

    expect(mapProps.current?.navigation).toEqual({ kind: 'none' });
    expect(screen.queryByText('Bắt đầu dẫn đường')).toBeNull();
  });

  it('does not open guidance without a Mapbox token', () => {
    signIn('Traveler');
    process.env.NEXT_PUBLIC_MAPBOX_ACCESS_TOKEN = '';
    window.history.replaceState(null, '', '/pois/356?navigate=1');

    render(<PoiDetailPage id="356" initialDetail={chuaCau} />);

    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('warns about the old-town vehicle hours next to the address, only inside the zone', () => {
    const { unmount } = render(<PoiDetailPage id="356" initialDetail={chuaCau} />);

    expect(screen.getByText(/Phố cổ Hội An hạn chế xe máy và ô tô theo khung giờ/)).toBeTruthy();
    expect(mapProps.current?.pedestrianZone).toMatchObject({ id: 'hoi-an-old-town' });
    unmount();

    render(<PoiDetailPage id="13" initialDetail={{ ...chuaCau, id: 13, name: 'Cầu Rồng', latitude: 16.061104, longitude: 108.227693 }} />);
    expect(screen.queryByText(/hạn chế xe máy và ô tô/)).toBeNull();
  });
});
