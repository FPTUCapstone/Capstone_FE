import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import type { TourRecommendationDto } from '../types/tour';
import { TourRecommendationsSection } from './TourRecommendationsSection';

const sampleRecommendations: TourRecommendationDto[] = [
  {
    tour: {
      tourId: 'tour-1',
      title: 'Ba ngày trải nghiệm Đà Nẵng và Hội An',
      destinations: ['Đà Nẵng', 'Hội An'],
      operatorName: 'TripMate Partner',
      durationDays: 3,
      basePrice: 1_890_000,
      currency: 'VND',
      representativeScheduleId: 'sch-1',
      departureAtUtc: '2027-01-04T00:00:00Z',
      availabilityStatus: 'Available',
      remainingSlots: 20,
      thumbnailUrl: null,
    },
    matchingScore: 100,
    matchingReasons: ['Interest tags'],
  },
  {
    tour: {
      tourId: 'tour-2',
      title: 'Hai ngày chậm rãi giữa phố cổ và biển Hội An',
      destinations: ['Hội An'],
      operatorName: 'TripMate Partner',
      durationDays: 2,
      basePrice: 1_190_000,
      currency: 'VND',
      representativeScheduleId: 'sch-2',
      departureAtUtc: '2027-01-04T00:00:00Z',
      availabilityStatus: 'Available',
      remainingSlots: 20,
      thumbnailUrl: null,
    },
    matchingScore: 86.6,
    matchingReasons: ['Destination'],
  },
];

afterEach(() => {
  cleanup();
});

describe('TourRecommendationsSection', () => {
  it('starts expanded and collapses to a compact header bar with count and expand button', () => {
    const onRefresh = vi.fn();
    const onPageChange = vi.fn();

    render(
      <TourRecommendationsSection
        recommendations={sampleRecommendations}
        isDemo={false}
        totalCount={8}
        page={1}
        totalPages={2}
        onRefresh={onRefresh}
        onPageChange={onPageChange}
      />,
    );

    const section = within(screen.getByRole('region', { name: 'Gợi ý tour cá nhân hóa' }));

    // Expanded by default
    expect(section.getByText('Ba ngày trải nghiệm Đà Nẵng và Hội An')).toBeTruthy();
    expect(section.getByText('Hai ngày chậm rãi giữa phố cổ và biển Hội An')).toBeTruthy();
    expect(section.getByRole('button', { name: 'Trang sau' })).toBeTruthy();

    const toggle = section.getByRole('button', { name: 'Thu gọn' });
    expect(toggle.getAttribute('aria-expanded')).toBe('true');
    const controlsId = toggle.getAttribute('aria-controls');
    expect(controlsId).toBeTruthy();
    expect(document.getElementById(controlsId!)).toBeTruthy();

    // Collapse the list
    fireEvent.click(toggle);

    expect(section.getByRole('button', { name: 'Mở rộng' })).toBe(toggle);
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    expect(section.queryByText('Ba ngày trải nghiệm Đà Nẵng và Hội An')).toBeNull();
    expect(section.queryByText('Hai ngày chậm rãi giữa phố cổ và biển Hội An')).toBeNull();
    expect(section.queryByRole('button', { name: 'Trang sau' })).toBeNull();

    // Compact header keeps title, matching count, preferences link, and refresh button
    expect(section.getByRole('heading', { name: 'Tour Dành Riêng Cho Bạn' })).toBeTruthy();
    expect(section.getByText('8 tour phù hợp')).toBeTruthy();
    expect(section.getByRole('link', { name: /Sở thích du lịch/ })).toBeTruthy();
    expect(section.getByRole('button', { name: /Làm mới/ })).toBeTruthy();

    // Expand again restores the cards and pagination
    fireEvent.click(toggle);

    expect(section.getByRole('button', { name: 'Thu gọn' })).toBe(toggle);
    expect(toggle.getAttribute('aria-expanded')).toBe('true');
    expect(section.getByText('Ba ngày trải nghiệm Đà Nẵng và Hội An')).toBeTruthy();
    expect(section.getByRole('button', { name: 'Trang sau' })).toBeTruthy();
  });

  it('does not render a collapse button when there are no recommendations', () => {
    render(
      <TourRecommendationsSection
        recommendations={[]}
        isDemo={false}
        totalCount={0}
      />,
    );

    const section = within(screen.getByRole('region', { name: 'Gợi ý tour cá nhân hóa' }));
    expect(section.queryByRole('button', { name: /Thu gọn|Mở rộng/ })).toBeNull();
    expect(section.getByText(/Không tìm thấy tour phù hợp/)).toBeTruthy();
  });

  it('keeps error alerts visible while collapsed and reveals empty state if recommendations clear', () => {
    const { rerender } = render(
      <TourRecommendationsSection
        recommendations={sampleRecommendations}
        isDemo={false}
        totalCount={2}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Thu gọn' }));
    expect(screen.queryByText('Ba ngày trải nghiệm Đà Nẵng và Hội An')).toBeNull();

    rerender(
      <TourRecommendationsSection
        recommendations={sampleRecommendations}
        isDemo={false}
        totalCount={2}
        errorCode="MSG127"
      />,
    );
    expect(screen.getByRole('alert').textContent).toContain('Không thể cập nhật gợi ý tour');

    rerender(
      <TourRecommendationsSection
        recommendations={[]}
        isDemo={false}
        totalCount={0}
      />,
    );
    expect(screen.getByText(/Không tìm thấy tour phù hợp/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Thu gọn|Mở rộng/ })).toBeNull();
  });
});
