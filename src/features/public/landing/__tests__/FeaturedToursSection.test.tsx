import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FeaturedToursSection } from '../components/FeaturedToursSection';
import { getTourDetail, searchTours } from '@/features/public/tours/services/tourApi';
import { TourApiError, type PagedToursResponseDto, type TourDetailDto, type TourSearchItemDto } from '@/features/public/tours/types/tour';

vi.mock('@/features/public/tours/services/tourApi', () => ({
  searchTours: vi.fn(),
  getTourDetail: vi.fn(),
}));

function tour(id: string): TourSearchItemDto {
  return {
    tourId: id, title: `Khám phá Sơn Trà ${id}`, destinations: ['Đà Nẵng'],
    operatorName: 'Đơn vị lữ hành Sơn Trà', durationDays: 1, basePrice: 240000,
    currency: 'VND', representativeScheduleId: null, departureAtUtc: null,
    availabilityStatus: 'NoUpcomingSchedule', remainingSlots: null, thumbnailUrl: null,
  };
}

function catalog(items: TourSearchItemDto[]): PagedToursResponseDto {
  return { page: 1, pageSize: 6, asOfUtc: '2026-12-07T00:00:00Z', totalCount: items.length, totalPages: 1, items };
}

function detail(id: string): TourDetailDto {
  return {
    ...tour(id), description: '', aggregateRating: null, reviewCount: 0, images: [],
    inclusions: [], exclusions: [], cancellationPolicy: '', meetingPoint: '', schedules: [], itinerary: [], reviews: [],
  };
}

beforeEach(() => {
  vi.mocked(searchTours).mockReset().mockResolvedValue(catalog(['101', '102', '103', '104'].map(tour)));
  vi.mocked(getTourDetail).mockReset().mockImplementation(async (id) => detail(id));
  window.matchMedia = vi.fn().mockImplementation((media: string) => ({
    matches: false, media, addEventListener: vi.fn(), removeEventListener: vi.fn(),
  }));
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('FeaturedToursSection', () => {
  it('uses the public catalog and links every tour to its own real detail page', async () => {
    render(<FeaturedToursSection />);
    expect(screen.getByRole('status').textContent).toMatch(/Đang tải/);
    const first = await screen.findByRole('link', { name: /Khám phá Sơn Trà 101/ });
    expect(first.getAttribute('href')).toBe('/tours/101');
    expect(screen.getAllByText('Đơn vị lữ hành Sơn Trà')).toHaveLength(4);
    expect(screen.getAllByText(/240.000/)).toHaveLength(4);
    expect(screen.getByRole('link', { name: /Xem tất cả tour/ }).getAttribute('href')).toBe('/tours');
    expect(screen.queryByText(/Đã kiểm duyệt|Bảo chứng|Verified Partner/)).toBeNull();
  });

  it('requests a destination from the catalog and clears the previous cards', async () => {
    render(<FeaturedToursSection />);
    await screen.findByRole('link', { name: /Khám phá Sơn Trà 101/ });
    vi.mocked(searchTours).mockResolvedValueOnce(catalog([]));
    fireEvent.click(screen.getByRole('button', { name: 'Hội An' }));
    await screen.findByText(/Chưa có tour/);
    expect(vi.mocked(searchTours).mock.lastCall?.[0].get('destination')).toBe('Hội An');
    expect(screen.queryByRole('link', { name: /Khám phá Sơn Trà 101/ })).toBeNull();
  });

  it('loads published selections in order and omits subsequently withdrawn tours', async () => {
    vi.mocked(getTourDetail).mockImplementation(async (id) => {
      if (id === '103') throw new TourApiError('Not found', 404);
      return detail(id);
    });
    render(<FeaturedToursSection featuredTourIds={['104', '103', '101']} />);
    await screen.findByRole('link', { name: /Khám phá Sơn Trà 101/ });
    expect(screen.getAllByRole('heading', { level: 3 }).map(node => node.textContent))
      .toEqual(['Khám phá Sơn Trà 104', 'Khám phá Sơn Trà 101']);
    expect(searchTours).not.toHaveBeenCalled();
  });

  it('keeps an intentionally empty published selection empty', () => {
    render(<FeaturedToursSection featuredTourIds={[]} />);
    expect(screen.getByText(/Chưa có tour/)).toBeDefined();
    expect(screen.getByRole('link', { name: /Xem tất cả tour/ })).toBeDefined();
    expect(searchTours).not.toHaveBeenCalled();
    expect(getTourDetail).not.toHaveBeenCalled();
  });

  it('supports retry on API errors without substituting a fictitious listing', async () => {
    vi.mocked(searchTours).mockRejectedValueOnce(new Error('unavailable'));
    render(<FeaturedToursSection />);
    await screen.findByRole('button', { name: /Thử lại/ });
    expect(screen.queryByRole('heading', { level: 3 })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /Thử lại/ }));
    expect(await screen.findByRole('link', { name: /Khám phá Sơn Trà 101/ })).toBeDefined();
  });

  it('handles manual carousel navigation and hides controls at the edges', async () => {
    render(<FeaturedToursSection />);
    await screen.findByRole('link', { name: /Khám phá Sơn Trà 101/ });
    const carousel = screen.getByRole('region', { name: /Tour trải nghiệm bản địa/i });
    expect(within(carousel).getAllByRole('group')).toHaveLength(4);
    expect(screen.queryByRole('button', { name: 'Tour trước đó' })).toBeNull();
    fireEvent.keyDown(carousel, { key: 'ArrowRight' });
    expect(screen.getAllByRole('tab')[1].getAttribute('aria-selected')).toBe('true');
    fireEvent.click(screen.getByRole('button', { name: 'Tour trước đó' }));
    expect(screen.getAllByRole('tab')[0].getAttribute('aria-selected')).toBe('true');
    fireEvent.click(screen.getAllByRole('tab')[3]);
    expect(screen.queryByRole('button', { name: 'Tour tiếp theo' })).toBeNull();
  });

  it('pauses playback on interaction and respects reduced motion', async () => {
    vi.useFakeTimers();
    const { unmount } = render(<FeaturedToursSection />);
    await act(async () => {});
    const carousel = screen.getByRole('region', { name: /Tour trải nghiệm bản địa/i });
    act(() => { vi.advanceTimersByTime(4000); });
    expect(screen.getAllByRole('tab')[1].getAttribute('aria-selected')).toBe('true');
    fireEvent.mouseEnter(carousel);
    act(() => { vi.advanceTimersByTime(4000); });
    expect(screen.getAllByRole('tab')[1].getAttribute('aria-selected')).toBe('true');
    unmount();
    window.matchMedia = vi.fn().mockImplementation((media: string) => ({
      matches: media.includes('prefers-reduced-motion'), media, addEventListener: vi.fn(), removeEventListener: vi.fn(),
    }));
    render(<FeaturedToursSection />);
    await act(async () => {});
    act(() => { vi.advanceTimersByTime(4000); });
    expect(screen.getAllByRole('tab')[0].getAttribute('aria-selected')).toBe('true');
  });
});
