import React from 'react';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { TravelServicesQuickDrawer } from './TravelServicesQuickDrawer';
import * as commercialServiceApi from './commercialServiceApi';
import * as stayApi from '@/features/stays/stayApi';

describe('TravelServicesQuickDrawer', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    cleanup();
  });

  it('loads vehicle services on open and links to full detail & catalog pages with itineraryId', async () => {
    vi.spyOn(commercialServiceApi, 'exploreCommercialServices').mockResolvedValueOnce({
      page: 1,
      pageSize: 12,
      totalCount: 1,
      totalPages: 1,
      items: [
        {
          id: 55,
          category: 'Vehicle',
          name: 'Honda Vision 2024',
          providerName: 'Thuê xe Minh Phát',
          description: 'Giao xe tận khách sạn',
          priceAmount: 130000,
          currencyCode: 'VND',
          priceUnit: 'PerDay',
          priceIncludesTax: true,
          refundableDepositAmount: 500000,
          capacity: 2,
          attributes: {},
          coverImageUrl: null,
          poiId: null,
          fulfilmentLocationLabel: 'Hải Châu, Đà Nẵng',
          lastUpdatedAtUtc: '2026-10-01T00:00:00Z',
        },
      ],
    });

    const onClose = vi.fn();
    render(
      <TravelServicesQuickDrawer
        initialTab="Vehicle"
        itineraryId={42}
        onClose={onClose}
      />,
    );

    expect(screen.getByText('Dịch vụ cho lịch trình #42')).toBeDefined();
    expect(await screen.findByText('Honda Vision 2024')).toBeDefined();
    expect(screen.getByText(/Thuê xe Minh Phát/)).toBeDefined();

    const detailLink = screen.getByRole('link', { name: /Xem chi tiết & Đặt/i });
    expect(detailLink.getAttribute('href')).toBe('/services/55?itineraryId=42');

    const fullCatalogLink = screen.getByRole('link', { name: /Mở toàn trang Dịch vụ/i });
    expect(fullCatalogLink.getAttribute('href')).toBe('/services?category=Vehicle&itineraryId=42');

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('switches to Stays tab and allows selecting a stay as starting point', async () => {
    vi.spyOn(commercialServiceApi, 'exploreCommercialServices').mockResolvedValue({
      page: 1,
      pageSize: 12,
      totalCount: 0,
      totalPages: 0,
      items: [],
    });
    vi.spyOn(stayApi, 'stayRequest').mockResolvedValueOnce([
      {
        poiId: 901,
        name: 'Sala Danang Beach Hotel',
        address: '36 Lâm Hoành, Sơn Trà',
        latitude: 16.064,
        longitude: 108.245,
        description: 'Khách sạn ven biển Mỹ Khê',
        published: true,
        acceptingRequests: true,
        imageUrl: null,
      },
    ]);

    const onSelectStayAsStart = vi.fn();
    const onClose = vi.fn();

    render(
      <TravelServicesQuickDrawer
        initialTab="Vehicle"
        openLinksInNewTab
        onSelectStayAsStart={onSelectStayAsStart}
        onClose={onClose}
      />,
    );

    fireEvent.click(screen.getByRole('tab', { name: /Lưu trú/i }));

    expect(await screen.findByText('Sala Danang Beach Hotel')).toBeDefined();

    const detailLink = screen.getByRole('link', { name: /Xem chi tiết & Hỏi phòng/i });
    expect(detailLink.getAttribute('href')).toBe('/stays/901');
    expect(detailLink.getAttribute('target')).toBe('_blank');

    fireEvent.click(screen.getByRole('button', { name: 'Chọn làm điểm đi' }));

    await waitFor(() => {
      expect(onSelectStayAsStart).toHaveBeenCalledWith(
        expect.objectContaining({ poiId: 901, name: 'Sala Danang Beach Hotel' }),
      );
      expect(onClose).toHaveBeenCalledTimes(1);
    });
  });
});
