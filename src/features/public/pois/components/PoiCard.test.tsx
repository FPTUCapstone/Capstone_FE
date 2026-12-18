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
});
