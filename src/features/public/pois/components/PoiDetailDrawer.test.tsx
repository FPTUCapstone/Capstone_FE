import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { fetchPoiDetail } from '../services/poiApi';
import type { PoiDetail, PoiSummary } from '../types/poi';
import { PoiDetailDrawer } from './PoiDetailDrawer';

vi.mock('../services/poiApi', () => ({
  fetchPoiDetail: vi.fn(),
}));

const summary: PoiSummary = {
  id: 42,
  name: 'Đỉnh Bàn Cờ',
  categoryId: 1,
  categoryName: 'Thiên nhiên',
  latitude: 16.12,
  longitude: 108.28,
  address: 'Bán đảo Sơn Trà, Đà Nẵng',
  city: 'Đà Nẵng',
  indoorOutdoor: 'Outdoor',
  averageVisitDurationMinutes: 90,
  hasShelter: false,
  averageRating: 4.8,
  reviewCount: 120,
  thumbnailUrl: null,
  distanceKm: 6.5,
  isOpenNow: true,
};

const detail: PoiDetail = {
  ...summary,
  description: 'Điểm ngắm toàn cảnh thành phố Đà Nẵng từ đỉnh Sơn Trà.',
  status: 'Active',
  scenicScore: 9.2,
  photoRating: 9.0,
  estimatedVisitCost: 0,
  costKind: 'AdmissionTicket',
  openingHours: [
    { dayOfWeek: 1, openTime: '06:00:00', closeTime: '18:00:00', isClosed: false },
  ],
  photos: [],
  tags: [{ id: 1, name: 'Ngắm cảnh' }],
  createdAtUtc: '2026-01-01T00:00:00Z',
  updatedAtUtc: '2026-01-01T00:00:00Z',
  isVerified: true,
  visitTips: 'Nên đi vào sáng sớm hoặc chiều mát.',
};

describe('PoiDetailDrawer', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(fetchPoiDetail).mockResolvedValue(detail);
  });

  afterEach(cleanup);

  it('shows details directly in a drawer with full-page link and closes on Escape', async () => {
    const onClose = vi.fn();
    render(<PoiDetailDrawer poi={summary} onClose={onClose} />);

    expect(screen.getByRole('dialog', { name: 'Chi tiết Đỉnh Bàn Cờ' })).toBeTruthy();
    expect(await screen.findByText(/Điểm ngắm toàn cảnh thành phố Đà Nẵng/)).toBeTruthy();
    expect(screen.getByText('Nên đi vào sáng sớm hoặc chiều mát.')).toBeTruthy();
    expect(screen.getByRole('link', { name: /Mở trang riêng/ }).getAttribute('href')).toBe('/pois/42');
    expect(screen.queryByRole('link', { name: /Google Maps/i })).toBeNull();

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
