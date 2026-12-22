import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  createAdminTourMarketPrice,
  deleteAdminTourMarketPrice,
  getAdminTourMarketPrices,
  listAdminTourMarketPrices,
  updateAdminTourMarketPrice,
} from '../services/adminTourMarketPriceApi';
import type { AdminTourMarketPricesDto, PagedAdminTourMarketPriceListDto } from '../types';
import { AdminTourMarketPricesView } from './AdminTourMarketPricesView';

vi.mock('../services/adminTourMarketPriceApi', () => ({
  listAdminTourMarketPrices: vi.fn(),
  getAdminTourMarketPrices: vi.fn(),
  createAdminTourMarketPrice: vi.fn(),
  updateAdminTourMarketPrice: vi.fn(),
  deleteAdminTourMarketPrice: vi.fn(),
}));

const listPayload: PagedAdminTourMarketPriceListDto = {
  page: 1,
  pageSize: 15,
  totalCount: 1,
  totalPages: 1,
  asOfUtc: '2026-12-22T09:00:00Z',
  items: [
    {
      tourId: '170',
      title: 'Bà Nà Hills & Cầu Vàng trọn gói',
      destinations: ['Đà Nẵng'],
      operatorName: 'Danang Heritage',
      status: 'Published',
      durationDays: 1,
      basePrice: 1_350_000,
      currency: 'VND',
      totalReferenceCount: 1,
      activeReferenceCount: 1,
      summary: {
        referenceCount: 1,
        lowestExternalPrice: 1_450_000,
        highestExternalPrice: 1_450_000,
        averageExternalPrice: 1_450_000,
        lowestExternalPricePerDay: 1_450_000,
        averageExternalPricePerDay: 1_450_000,
        savingsVsLowestVnd: 100_000,
        savingsVsLowestPercent: 6.9,
        savingsVsAverageVnd: 100_000,
        savingsVsAveragePercent: 6.9,
        position: 'Cheaper',
        lastObservedAtUtc: '2026-12-22T09:00:00Z',
      },
    },
  ],
};

const detailPayload: AdminTourMarketPricesDto = {
  tourId: '170',
  title: 'Bà Nà Hills & Cầu Vàng trọn gói',
  destinations: ['Đà Nẵng'],
  operatorName: 'Danang Heritage',
  status: 'Published',
  durationDays: 1,
  basePrice: 1_350_000,
  tripMatePricePerDay: 1_350_000,
  currency: 'VND',
  summary: listPayload.items[0].summary,
  references: [
    {
      referenceId: '10',
      tourId: '170',
      sourceName: 'Klook',
      externalTourTitle: 'Tour Bà Nà Hills Klook 1 ngày',
      externalUrl: 'https://www.klook.com/vi/search/result/?query=Ba+Na',
      priceVnd: 1_450_000,
      currency: 'VND',
      durationDays: 1,
      pricePerDay: 1_450_000,
      priceDiffVnd: 100_000,
      priceDiffPercent: 6.9,
      inclusionsSummary: 'Cáp treo, buffet trưa',
      notes: 'Gói ghép đoàn',
      observedAtUtc: '2026-12-22T09:00:00Z',
      isActive: true,
      createdAtUtc: '2026-12-22T09:00:00Z',
      updatedAtUtc: '2026-12-22T09:00:00Z',
    },
  ],
  quickSearchLinks: [
    { sourceName: 'Klook', searchUrl: 'https://www.klook.com/vi/search/result/?query=Ba+Na' },
  ],
  asOfUtc: '2026-12-22T09:00:00Z',
};

describe('AdminTourMarketPricesView', () => {
  beforeEach(() => {
    vi.mocked(listAdminTourMarketPrices).mockReset().mockResolvedValue(listPayload);
    vi.mocked(getAdminTourMarketPrices).mockReset().mockResolvedValue(detailPayload);
    vi.mocked(createAdminTourMarketPrice).mockReset().mockResolvedValue(detailPayload.references[0]);
    vi.mocked(updateAdminTourMarketPrice).mockReset().mockResolvedValue(detailPayload.references[0]);
    vi.mocked(deleteAdminTourMarketPrice).mockReset().mockResolvedValue(undefined);
  });

  it('loads tours, displays saved references, and lets Staff/Admin add and delete a reference', async () => {
    render(<AdminTourMarketPricesView />);

    await waitFor(() => expect(screen.getByText('Tour Bà Nà Hills Klook 1 ngày')).toBeTruthy());

    fireEvent.click(screen.getByRole('button', { name: /Thêm nguồn giá/ }));
    const form = screen.getByRole('form', { name: 'Thêm nguồn giá đối chiếu mới' });
    fireEvent.click(within(form).getByRole('button', { name: 'Traveloka' }));
    fireEvent.change(within(form).getByLabelText(/Tên gói tour trên nơi bán khác/), {
      target: { value: 'Tour Bà Nà Traveloka' },
    });
    fireEvent.change(within(form).getByLabelText(/Link trang nguồn kiểm chứng/), {
      target: { value: 'https://www.traveloka.com/vi-vn/activities/search?st=Ba+Na' },
    });
    fireEvent.change(within(form).getByLabelText(/Giá tham chiếu/), {
      target: { value: '1390000' },
    });
    fireEvent.click(within(form).getByRole('button', { name: 'Thêm nguồn giá' }));

    await waitFor(() =>
      expect(createAdminTourMarketPrice).toHaveBeenCalledWith(
        '170',
        expect.objectContaining({
          sourceName: 'Traveloka',
          externalTourTitle: 'Tour Bà Nà Traveloka',
          priceVnd: 1_390_000,
        }),
      ),
    );

    fireEvent.click(await screen.findByRole('button', { name: 'Xóa' }));
    await waitFor(() => expect(deleteAdminTourMarketPrice).toHaveBeenCalledWith('170', '10'));
  });
});
