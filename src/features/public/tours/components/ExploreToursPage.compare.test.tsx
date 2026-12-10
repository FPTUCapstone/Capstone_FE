import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { AuthStorage } from '@/features/auth/session/authSession';
import { getTourCategories, getTourRecommendations, refreshTourRecommendations, searchTours } from '../services/tourApi';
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
  item({ tourId: '102', title: 'Bà Nà 1 ngày', basePrice: 1_250_000, durationDays: 1 }),
  item({ tourId: '103', title: 'Huế 3 ngày', basePrice: 2_400_000, durationDays: 3 }),
  item({ tourId: '104', title: 'Quảng Bình 4 ngày', basePrice: 3_900_000, durationDays: 4 }),
];

const toursResponse: PagedToursResponseDto = {
  page: 1,
  pageSize: 20,
  totalCount: tours.length,
  totalPages: 1,
  asOfUtc: '2026-12-10T00:00:00Z',
  items: tours,
};

const recommendations: TourRecommendationsResponseDto = {
  page: 1,
  pageSize: 20,
  totalCount: 1,
  totalPages: 1,
  asOfUtc: '2026-12-10T00:00:00Z',
  criteria: { destination: null, startDate: null, endDate: null, minBudget: null, maxBudget: null },
  items: [{ tour: tours[0], matchingScore: 86, matchingReasons: ['Hợp sở thích văn hóa'] }],
  isDemo: false,
};

function tourCard(id: string) {
  return document.querySelector(`[data-testid="tour-card"][data-tour-id="${id}"]`) as HTMLElement;
}

describe('ExploreToursPage: visible recommendations and price comparison (TM-249)', () => {
  beforeEach(() => {
    session.role = null;
    AuthStorage.clear();
    localStorage.setItem('tripmate.uc24.locale', 'vi');
    vi.mocked(searchTours).mockReset().mockResolvedValue(toursResponse);
    vi.mocked(getTourCategories).mockReset().mockResolvedValue([]);
    vi.mocked(getTourRecommendations).mockReset().mockResolvedValue(recommendations);
    vi.mocked(refreshTourRecommendations).mockReset().mockResolvedValue(recommendations);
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

  it('does not show the Guest prompt to a signed-in Traveler', async () => {
    signInAsTraveler();
    render(<ExploreToursPage />);
    await screen.findByRole('region', { name: 'Gợi ý tour cá nhân hóa' });

    expect(screen.queryByRole('region', { name: 'Gợi ý tour dành cho bạn' })).toBeNull();
  });

  it('compares two chosen tours and marks the cheapest one', async () => {
    render(<ExploreToursPage />);
    await screen.findByText('Hội An 2 ngày');

    fireEvent.click(screen.getByRole('checkbox', { name: 'So sánh tour Hội An 2 ngày' }));
    expect((screen.getByRole('button', { name: 'So sánh' }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByRole('checkbox', { name: 'So sánh tour Bà Nà 1 ngày' }));

    const tray = screen.getByRole('region', { name: 'So sánh giá' });
    expect(tray.textContent).toContain('Đã chọn 2/3 tour để so sánh');
    fireEvent.click(within(tray).getByRole('button', { name: 'So sánh' }));

    const dialog = screen.getByRole('dialog', { name: 'So sánh tour' });
    expect(within(dialog).getByRole('columnheader', { name: /Hội An 2 ngày/ })).toBeTruthy();
    expect(within(dialog).getByRole('columnheader', { name: /Bà Nà 1 ngày/ })).toBeTruthy();
    const totalRow = within(dialog).getByRole('rowheader', { name: 'Giá từ' }).closest('tr') as HTMLElement;
    expect(totalRow.querySelectorAll('[data-best="true"]')).toHaveLength(1);
    expect(within(totalRow).getByText(/800\.000/).closest('td')?.getAttribute('data-best')).toBe('true');
  });

  it('stops at three tours and keeps the unchosen boxes disabled', async () => {
    render(<ExploreToursPage />);
    await screen.findByText('Hội An 2 ngày');

    for (const title of ['Hội An 2 ngày', 'Bà Nà 1 ngày', 'Huế 3 ngày']) {
      fireEvent.click(screen.getByRole('checkbox', { name: `So sánh tour ${title}` }));
    }

    const fourth = screen.getByRole('checkbox', { name: 'So sánh tour Quảng Bình 4 ngày' }) as HTMLInputElement;
    expect(fourth.disabled).toBe(true);
    expect(within(screen.getByRole('region', { name: 'So sánh giá' })).getByRole('status').textContent).toContain('Đã chọn 3/3');
    expect((screen.getByRole('checkbox', { name: 'So sánh tour Huế 3 ngày' }) as HTMLInputElement).disabled).toBe(false);
  });

  it('clears the choice from the tray', async () => {
    render(<ExploreToursPage />);
    await screen.findByText('Hội An 2 ngày');
    fireEvent.click(screen.getByRole('checkbox', { name: 'So sánh tour Hội An 2 ngày' }));

    fireEvent.click(screen.getByRole('button', { name: 'Bỏ chọn' }));

    expect(screen.queryByRole('region', { name: 'So sánh giá' })).toBeNull();
    expect((screen.getByRole('checkbox', { name: 'So sánh tour Hội An 2 ngày' }) as HTMLInputElement).checked).toBe(false);
  });
});
