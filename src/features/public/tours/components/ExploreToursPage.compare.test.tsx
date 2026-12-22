import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { AuthStorage } from '@/features/auth/session/authSession';
import { getTourCategories, getTourRecommendations, refreshTourRecommendations, searchTours } from '../services/tourApi';
import { getTourMarketPriceSummaries, getTourMarketPrices } from '../services/tourMarketPriceApi';
import type { TourMarketComparisonDto, TourMarketPriceSummaryDto } from '../types/marketPrice';
import type { PagedToursResponseDto, TourRecommendationsResponseDto, TourSearchItemDto } from '../types/tour';
import { ExploreToursPage } from './ExploreToursPage';

const session = vi.hoisted(() => ({ role: null as string | null }));

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));

vi.mock('@/components/navigation/PublicNavigation', () => ({
  PublicNavigation: () => <div data-testid="public-navigation" />,
}));

vi.mock('@/features/auth/session/useWebSession', () => ({
  useWebSession: () =>
    session.role
      ? { status: 'authenticated', context: { userId: 1, role: session.role, status: 'Active' } }
      : { status: 'unauthenticated', context: null },
}));

vi.mock('../services/tourApi', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../services/tourApi')>();
  return {
    ...actual,
    searchTours: vi.fn(),
    getTourCategories: vi.fn(),
    getTourRecommendations: vi.fn(),
    refreshTourRecommendations: vi.fn(),
  };
});

vi.mock('../services/tourMarketPriceApi', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../services/tourMarketPriceApi')>();
  return {
    ...actual,
    getTourMarketPriceSummaries: vi.fn(),
    getTourMarketPrices: vi.fn(),
  };
});

function item(overrides: Partial<TourSearchItemDto>): TourSearchItemDto {
  return {
    tourId: '1',
    title: 'Tour',
    destinations: ['Đà Nẵng'],
    operatorName: 'Operator',
    durationDays: 2,
    basePrice: 1_000_000,
    currency: 'VND',
    representativeScheduleId: null,
    departureAtUtc: '2026-12-20T01:00:00Z',
    availabilityStatus: 'Available',
    remainingSlots: 5,
    thumbnailUrl: null,
    ...overrides,
  };
}

const tours: TourSearchItemDto[] = [
  item({ tourId: '101', title: 'Hội An 2 ngày', basePrice: 800_000, durationDays: 2 }),
  item({ tourId: '102', title: 'Bà Nà 1 ngày', basePrice: 1_350_000, durationDays: 1 }),
];

const toursResponse: PagedToursResponseDto = {
  page: 1,
  pageSize: 20,
  totalCount: tours.length,
  totalPages: 1,
  asOfUtc: '2026-12-22T00:00:00Z',
  items: tours,
};

const recommendations: TourRecommendationsResponseDto = {
  page: 1,
  pageSize: 20,
  totalCount: 1,
  totalPages: 1,
  asOfUtc: '2026-12-22T00:00:00Z',
  criteria: { destination: null, startDate: null, endDate: null, minBudget: null, maxBudget: null },
  items: [{ tour: tours[0], matchingScore: 86, matchingReasons: ['Hợp sở thích văn hóa'] }],
  isDemo: false,
};

const baNaSummary: TourMarketPriceSummaryDto = {
  referenceCount: 2,
  lowestExternalPrice: 1_390_000,
  highestExternalPrice: 1_450_000,
  averageExternalPrice: 1_420_000,
  lowestExternalPricePerDay: 1_390_000,
  averageExternalPricePerDay: 1_420_000,
  savingsVsLowestVnd: 40_000,
  savingsVsLowestPercent: 2.9,
  savingsVsAverageVnd: 70_000,
  savingsVsAveragePercent: 4.9,
  position: 'Cheaper',
  lastObservedAtUtc: '2026-12-22T09:00:00Z',
};

const baNaComparison: TourMarketComparisonDto = {
  tourId: '102',
  tourTitle: 'Bà Nà 1 ngày',
  destinations: ['Đà Nẵng'],
  durationDays: 1,
  tripMatePrice: 1_350_000,
  tripMatePricePerDay: 1_350_000,
  currency: 'VND',
  summary: baNaSummary,
  references: [
    {
      referenceId: '11',
      sourceName: 'Traveloka',
      externalTourTitle: 'Tour Bà Nà Hills Traveloka 1 ngày',
      externalUrl: 'https://www.traveloka.com/vi-vn/activities/search?st=Ba+Na',
      priceVnd: 1_390_000,
      currency: 'VND',
      durationDays: 1,
      pricePerDay: 1_390_000,
      priceDiffVnd: 40_000,
      priceDiffPercent: 2.9,
      inclusionsSummary: 'Cáp treo, buffet trưa',
      notes: 'Đón trung tâm Đà Nẵng',
      observedAtUtc: '2026-12-22T09:00:00Z',
    },
    {
      referenceId: '12',
      sourceName: 'Klook',
      externalTourTitle: 'Tour Bà Nà Hills Klook 1 ngày',
      externalUrl: 'https://www.klook.com/vi/search/result/?query=Ba+Na',
      priceVnd: 1_450_000,
      currency: 'VND',
      durationDays: 1,
      pricePerDay: 1_450_000,
      priceDiffVnd: 100_000,
      priceDiffPercent: 6.9,
      inclusionsSummary: 'Cáp treo, buffet trưa, HDV',
      notes: null,
      observedAtUtc: '2026-12-22T09:00:00Z',
    },
  ],
  quickSearchLinks: [
    { sourceName: 'Klook', searchUrl: 'https://www.klook.com/vi/search/result/?query=Ba+Na' },
    { sourceName: 'Traveloka', searchUrl: 'https://www.traveloka.com/vi-vn/activities/search?st=Ba+Na' },
  ],
  asOfUtc: '2026-12-22T09:00:00Z',
};

function tourCard(id: string) {
  return document.querySelector(`[data-testid="tour-card"][data-tour-id="${id}"]`) as HTMLElement;
}

describe('ExploreToursPage: recommendations and external tour market price comparison', () => {
  beforeEach(() => {
    session.role = null;
    AuthStorage.clear();
    localStorage.setItem('tripmate.uc24.locale', 'vi');
    vi.mocked(searchTours).mockReset().mockResolvedValue(toursResponse);
    vi.mocked(getTourCategories).mockReset().mockResolvedValue([]);
    vi.mocked(getTourRecommendations).mockReset().mockResolvedValue(recommendations);
    vi.mocked(refreshTourRecommendations).mockReset().mockResolvedValue(recommendations);
    vi.mocked(getTourMarketPriceSummaries).mockReset().mockResolvedValue({ '102': baNaSummary });
    vi.mocked(getTourMarketPrices).mockReset().mockResolvedValue(baNaComparison);
  });

  afterEach(() => {
    localStorage.removeItem('tripmate.uc24.locale');
    AuthStorage.clear();
  });

  function signInAsTraveler() {
    session.role = 'Traveler';
    AuthStorage.accept(
      { userId: 1, role: 'Traveler', status: 'Active', email: 'qa@example.test', fullName: 'QA', accessToken: 'tok', accessTokenExpiresAtUtc: '2099-01-01T00:00:00Z' },
      false,
    );
  }

  it('puts the personalised tours above the tour list for a signed-in Traveler', async () => {
    signInAsTraveler();
    render(<ExploreToursPage />);

    const region = await screen.findByRole('region', { name: 'Gợi ý tour cá nhân hóa' });
    const heading = document.getElementById('tour-results-heading') as HTMLElement;

    expect(region.compareDocumentPosition(heading) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('marks the listed tours that match the Traveler with their matching score', async () => {
    signInAsTraveler();
    render(<ExploreToursPage />);
    await screen.findByRole('region', { name: 'Gợi ý tour cá nhân hóa' });

    await waitFor(() => expect(within(tourCard('101')).getByText('Phù hợp 86%')).toBeTruthy());
    expect(within(tourCard('102')).queryByText(/Phù hợp/)).toBeNull();
  });

  it('invites a Guest to sign in for tour recommendations, without requesting any', async () => {
    render(<ExploreToursPage />);

    const prompt = await screen.findByRole('region', { name: 'Gợi ý tour dành cho bạn' });
    expect(prompt.textContent).toContain('Đăng nhập');
    expect(within(prompt).getByRole('link', { name: 'Đăng nhập' }).getAttribute('href')).toBe(
      '/sign-in?returnUrl=%2Ftours',
    );
    expect(getTourRecommendations).not.toHaveBeenCalled();
    expect(screen.queryByRole('region', { name: 'Gợi ý tour cá nhân hóa' })).toBeNull();
  });

  it('shows market price badge on tour cards and opens external seller comparison modal without legacy checkboxes', async () => {
    render(<ExploreToursPage />);
    await screen.findByText('Bà Nà 1 ngày');

    expect(screen.queryByRole('checkbox', { name: /So sánh tour/ })).toBeNull();
    await waitFor(() => expect(within(tourCard('102')).getByText('Rẻ hơn nơi khác ~4.9%')).toBeTruthy());

    fireEvent.click(within(tourCard('102')).getByRole('button', { name: 'So sánh giá tour Bà Nà 1 ngày với nơi khác' }));

    const dialog = await screen.findByRole('dialog', { name: 'Bà Nà 1 ngày' });
    await waitFor(() => expect(within(dialog).getByText('Tour Bà Nà Hills Klook 1 ngày')).toBeTruthy());
    expect(within(dialog).getByText('Tour Bà Nà Hills Traveloka 1 ngày')).toBeTruthy();
    expect(within(dialog).getByRole('link', { name: 'Xem gói tour tham khảo trên Klook' }).getAttribute('rel')).toBe(
      'noopener noreferrer',
    );

    fireEvent.click(within(dialog).getByRole('button', { name: 'Đóng bảng so sánh giá' }));
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});
