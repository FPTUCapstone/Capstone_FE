import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { PoiSummary } from '../types/poi';
import { PoiCard } from './PoiCard';

const poi: PoiSummary = {
  id: 42, name: 'Bảo tàng', categoryId: 1, categoryName: 'Văn hóa',
  latitude: 16, longitude: 108, address: 'Đà Nẵng', indoorOutdoor: 'Indoor',
  averageVisitDurationMinutes: 60, hasShelter: false, averageRating: 4.5,
  reviewCount: 100, thumbnailUrl: null, distanceKm: null, isOpenNow: false,
  recommendationReason: 'Phù hợp sở thích văn hóa', isHighlight: true,
  estimatedVisitCost: 50000, costKind: 'AdmissionTicket',
};

afterEach(cleanup);

describe('PoiCard', () => {
  it('shows the personal reason and ticket estimate without repeating the popularity reason', () => {
    render(<PoiCard poi={poi} showRankReason rank={1} />);
    expect(screen.getByText('Phù hợp sở thích văn hóa')).toBeTruthy();
    expect(screen.queryByText(/Gợi ý (dành )?cho bạn/)).toBeNull();
    expect(screen.getByText('Địa điểm nổi bật')).toBeTruthy();
    expect(screen.getByText(/Giá vé dự kiến/)).toBeTruthy();
    expect(screen.getByText('Chưa rõ giờ mở cửa')).toBeTruthy();
    expect(screen.queryByText(/Nổi bật tại/)).toBeNull();
    const categoryBadge = screen
      .getAllByText('Văn hóa')
      .map((el) => el.closest('span.rounded-full'))
      .find(Boolean);
    expect(categoryBadge?.className).toContain('bg-[#F1ECE0]');
    expect(categoryBadge?.className).toContain('text-[#66461D]');
  });

  it('shows top-right rating without repeating popularity text when no personal reason is set', () => {
    render(<PoiCard poi={{ ...poi, recommendationReason: null, city: 'Đà Nẵng' }} showRankReason rank={1} />);
    expect(screen.getByText('4.5')).toBeTruthy();
    expect(screen.getByText('(100)')).toBeTruthy();
    expect(screen.queryByText(/Nổi bật tại/)).toBeNull();
  });

  it('opens the in-place detail drawer when clicking the POI title', () => {
    const onOpenDetail = vi.fn();
    const onSelect = vi.fn();
    render(<PoiCard poi={poi} onOpenDetail={onOpenDetail} onSelect={onSelect} />);

    expect(screen.queryByRole('link', { name: 'Bảo tàng' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Bảo tàng' }));

    expect(onSelect).toHaveBeenCalledWith(poi);
    expect(onOpenDetail).toHaveBeenCalledWith(poi);
  });

  it('offers "Không quan tâm" on a promoted place and reports it without selecting the card', () => {
    const onNotInterested = vi.fn();
    const onSelect = vi.fn();
    render(<PoiCard poi={poi} onNotInterested={onNotInterested} onSelect={onSelect} />);

    fireEvent.click(screen.getByRole('button', { name: 'Không quan tâm Bảo tàng' }));

    expect(onNotInterested).toHaveBeenCalledWith(poi);
    expect(onSelect).not.toHaveBeenCalled();
  });

  it('hides "Không quan tâm" without a reason, without a handler, or for a saved place', () => {
    const favorites = { isFavorite: (id: number) => id === 42, toggleFavorite: vi.fn(), favoriteError: null };
    const { rerender } = render(<PoiCard poi={{ ...poi, recommendationReason: null }} onNotInterested={vi.fn()} />);
    expect(screen.queryByRole('button', { name: /Không quan tâm/ })).toBeNull();
    rerender(<PoiCard poi={poi} />);
    expect(screen.queryByRole('button', { name: /Không quan tâm/ })).toBeNull();
    rerender(<PoiCard poi={poi} favorites={favorites} onNotInterested={vi.fn()} />);
    expect(screen.queryByRole('button', { name: /Không quan tâm/ })).toBeNull();
  });
});
