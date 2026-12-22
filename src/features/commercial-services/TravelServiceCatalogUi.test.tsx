import React from 'react';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { CommercialServicesCatalog } from './CommercialServicesCatalog';
import * as commercialServiceApi from './commercialServiceApi';
import { TravelServicesTabs } from './TravelServicesTabs';
import { StayCatalog } from '@/features/stays/TravelerStays';
import * as stayApi from '@/features/stays/stayApi';

vi.mock('@/features/auth/session/useAuthContext', () => ({ useAuthContext: () => null }));

const OPEN_STAY: stayApi.StayFacility = {
  poiId: 367,
  name: 'Phố Cổ Riverside Homestay',
  address: '188 Cửa Đại, Hội An',
  latitude: 15.8801,
  longitude: 108.338,
  description: 'Homestay ven sông Thu Bồn.',
  published: true,
  acceptingRequests: true,
};

const CLOSED_STAY: stayApi.StayFacility = {
  ...OPEN_STAY,
  poiId: 377,
  name: 'Khách sạn Cố Đô Huế',
  acceptingRequests: false,
};

const VEHICLE: commercialServiceApi.CommercialServiceListItem = {
  id: 55,
  category: 'Vehicle',
  name: 'Honda Vision 2024',
  providerName: 'Thuê xe Minh Phát',
  description: 'Giao xe tận khách sạn',
  priceAmount: 130000,
  currencyCode: 'VND',
  priceUnit: 'PerDay',
  priceIncludesTax: true,
  refundableDepositAmount: null,
  capacity: 2,
  attributes: {},
  coverImageUrl: null,
  poiId: null,
  fulfilmentLocationLabel: 'Hải Châu, Đà Nẵng',
  lastUpdatedAtUtc: '2026-10-01T00:00:00Z',
};

describe('Travel service catalogs share one layout', () => {
  it('applies the accepting filter from the detail link and scopes an empty page to loaded stays', async () => {
    vi.spyOn(stayApi, 'stayRequest').mockResolvedValueOnce(
      Array.from({ length: 30 }, (_, i) => ({ ...CLOSED_STAY, poiId: 100 - i })),
    );
    render(<StayCatalog initialStatus="open" />);
    expect(await screen.findByText(/trong số cơ sở đã tải/)).toBeDefined();
    expect(screen.getByRole('button', { name: 'Đang nhận yêu cầu' }).getAttribute('aria-pressed')).toBe('true');
  });

  it('round trips a filtered page through the vehicle detail link', async () => {
    const explore = vi.spyOn(commercialServiceApi, 'exploreCommercialServices').mockResolvedValueOnce({
      page: 2, pageSize: 12, totalCount: 13, totalPages: 2, items: [VEHICLE],
    });
    vi.spyOn(commercialServiceApi, 'getCommercialServiceAvailability').mockResolvedValue([]);
    render(<CommercialServicesCatalog category="Vehicle" itineraryId={4} initialQuery="Vision" initialPage={2} />);
    const link = await screen.findByRole('link', { name: 'Xem & thuê' });
    expect(explore).toHaveBeenCalledWith(expect.objectContaining({ search: 'Vision', page: 2 }));
    expect(link.getAttribute('href')).toBe('/services/55?itineraryId=4&q=Vision&page=2');
  });

  it('saves submitted search in the list URL for browser Back', async () => {
    const original = window.location.href;
    window.history.replaceState(null, '', '/services?category=Vehicle&itineraryId=4');
    try {
      vi.spyOn(commercialServiceApi, 'exploreCommercialServices').mockResolvedValue({
        page: 1, pageSize: 12, totalCount: 1, totalPages: 1, items: [VEHICLE],
      });
      vi.spyOn(commercialServiceApi, 'getCommercialServiceAvailability').mockResolvedValue([]);
      render(<CommercialServicesCatalog category="Vehicle" itineraryId={4} />);
      await screen.findByRole('list');
      fireEvent.change(screen.getByLabelText('Tìm dịch vụ thuê xe'), { target: { value: ' Vision ' } });
      fireEvent.submit(screen.getByRole('search'));
      expect(window.location.search).toBe('?category=Vehicle&itineraryId=4&q=Vision');
      await screen.findByRole('list');
    } finally {
      window.history.replaceState(null, '', original);
    }
  });

  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    cleanup();
  });

  it('renders the stays catalog with the same hero, results bar and card list as the services catalog', async () => {
    vi.spyOn(stayApi, 'stayRequest').mockResolvedValueOnce([OPEN_STAY, CLOSED_STAY]);
    render(<StayCatalog itineraryId={4} />);

    expect(screen.getByRole('heading', { level: 1, name: 'Tìm nơi ở phù hợp cho chuyến đi của bạn' })).toBeDefined();
    expect(screen.getByRole('navigation', { name: 'Danh mục dịch vụ du lịch' })).toBeDefined();
    expect(screen.getByRole('search')).toBeDefined();
    expect(await screen.findByText('Đang hiển thị 2 cơ sở lưu trú')).toBeDefined();

    const cards = within(screen.getByRole('list')).getAllByRole('listitem');
    expect(cards).toHaveLength(2);
    expect(within(cards[0]).getByRole('link', { name: 'Gửi yêu cầu' }).getAttribute('href')).toBe('/stays/367?itineraryId=4');
    expect(within(cards[1]).getByRole('link', { name: 'Xem thông tin' }).getAttribute('href')).toBe('/stays/377?itineraryId=4');
  });

  it('filters stays by request status via the server query and clears the filter', async () => {
    const spy = vi.spyOn(stayApi, 'stayRequest')
      .mockResolvedValueOnce([OPEN_STAY, CLOSED_STAY])
      .mockResolvedValueOnce([OPEN_STAY])
      .mockResolvedValueOnce([OPEN_STAY, CLOSED_STAY]);
    render(<StayCatalog />);
    await screen.findByText('Phố Cổ Riverside Homestay');

    const filters = screen.getByRole('group', { name: 'Lọc theo trạng thái nhận yêu cầu' });
    fireEvent.click(within(filters).getByRole('button', { name: 'Đang nhận yêu cầu' }));
    expect(await screen.findByText('Đang hiển thị 1 cơ sở lưu trú')).toBeDefined();
    expect(screen.queryByText('Khách sạn Cố Đô Huế')).toBeNull();
    expect(spy).toHaveBeenNthCalledWith(
      2,
      '/stays?query=&acceptingRequests=true',
      expect.objectContaining({ signal: expect.any(AbortSignal) }),
    );

    fireEvent.click(screen.getByRole('button', { name: 'Xóa bộ lọc' }));
    expect(await screen.findByText('Khách sạn Cố Đô Huế')).toBeDefined();
    expect(within(filters).getByRole('button', { name: 'Tất cả' }).getAttribute('aria-pressed')).toBe('true');
    expect(spy).toHaveBeenNthCalledWith(
      3,
      '/stays?query=',
      expect.objectContaining({ signal: expect.any(AbortSignal) }),
    );
  });

  it('preserves acceptingRequests=true when loading the next stays page', async () => {
    const page1 = Array.from({ length: 30 }, (_, i) => ({ ...OPEN_STAY, poiId: 5400 - i, name: `Open ${5400 - i}` }));
    const a25 = { ...OPEN_STAY, poiId: 5240, name: 'A25 Hotel - Đà Nẵng' };
    const spy = vi.spyOn(stayApi, 'stayRequest')
      .mockResolvedValueOnce(page1)
      .mockResolvedValueOnce([a25]);

    render(<StayCatalog initialStatus="open" />);
    expect(await screen.findByText('Open 5400')).toBeDefined();
    expect(spy).toHaveBeenNthCalledWith(
      1,
      '/stays?query=&acceptingRequests=true',
      expect.objectContaining({ signal: expect.any(AbortSignal) }),
    );

    fireEvent.click(screen.getByRole('button', { name: /Xem thêm cơ sở lưu trú/i }));
    expect(await screen.findByText('A25 Hotel - Đà Nẵng')).toBeDefined();
    expect(spy).toHaveBeenNthCalledWith(2, '/stays?query=&acceptingRequests=true&beforeId=5371');
  });

  it('omits duplicate category tabs in TravelServicesTabs on the requests page and links back to the catalog', () => {
    render(<TravelServicesTabs active="Vehicle" mode="requests" itineraryId={4} />);
    const nav = screen.getByRole('navigation', { name: 'Danh mục dịch vụ du lịch' });
    for (const label of ['Lưu trú', 'Thuê xe', 'Nhà hàng']) {
      expect(within(nav).queryByRole('link', { name: label })).toBeNull();
    }
    const backToCatalog = within(nav).getByRole('link', { name: /Danh mục dịch vụ/i });
    expect(backToCatalog.getAttribute('href')).toBe('/services?category=Vehicle&itineraryId=4');
    expect(screen.getByRole('link', { name: /Yêu cầu của tôi/i }).getAttribute('aria-current')).toBe('page');

    cleanup();
    render(<TravelServicesTabs active="stays" mode="requests" />);
    expect(
      within(screen.getByRole('navigation', { name: 'Danh mục dịch vụ du lịch' }))
        .getByRole('link', { name: /Danh mục dịch vụ/i })
        .getAttribute('href'),
    ).toBe('/stays');
  });

  it('renders all three category tabs with active state in TravelServicesTabs catalog mode', () => {
    render(<TravelServicesTabs active="Restaurant" itineraryId={4} />);
    const nav = screen.getByRole('navigation', { name: 'Danh mục dịch vụ du lịch' });
    expect(within(nav).getByRole('link', { name: 'Lưu trú' }).getAttribute('aria-current')).toBeNull();
    expect(within(nav).getByRole('link', { name: 'Thuê xe' }).getAttribute('aria-current')).toBeNull();
    expect(within(nav).getByRole('link', { name: 'Nhà hàng' }).getAttribute('aria-current')).toBe('page');
    expect(screen.getByRole('link', { name: /Yêu cầu của tôi/i }).getAttribute('aria-current')).toBeNull();
  });

  it('renders the vehicle catalog with the shared hero and card list', async () => {
    vi.spyOn(commercialServiceApi, 'exploreCommercialServices').mockResolvedValueOnce({
      page: 1,
      pageSize: 12,
      totalCount: 1,
      totalPages: 1,
      items: [VEHICLE],
    });
    vi.spyOn(commercialServiceApi, 'getCommercialServiceAvailability').mockResolvedValue([
      { startsAt: '2026-12-20T01:00:00Z', quantity: 2, remainingQuantity: 2 },
    ]);
    render(<CommercialServicesCatalog category="Vehicle" itineraryId={4} />);

    expect(screen.getByRole('heading', { level: 1, name: 'Thuê xe linh hoạt theo lịch trình của bạn' })).toBeDefined();
    expect(screen.getByRole('search')).toBeDefined();
    expect(await screen.findByText('Tìm thấy 1 phương tiện')).toBeDefined();

    const cards = within(screen.getByRole('list')).getAllByRole('listitem');
    expect(cards).toHaveLength(1);
    expect(await within(cards[0]).findByText('Đang mở đặt')).toBeDefined();
    expect(commercialServiceApi.getCommercialServiceAvailability).toHaveBeenCalledWith(55, expect.anything());
    expect(within(cards[0]).getByRole('link', { name: 'Xem & thuê' }).getAttribute('href')).toBe('/services/55?itineraryId=4');
  });

  it.each([
    ['the booking API does not know the service (production case: no linked place)', () => Promise.reject(new commercialServiceApi.CommercialServiceApiError('not found', 404, 'ServiceProviderRequest.NotFound')), 'Chưa nhận đặt trực tuyến'],
    ['the provider closed new requests', () => Promise.reject(new commercialServiceApi.CommercialServiceApiError('closed', 409, 'MSG75')), 'Tạm ngừng nhận đặt'],
    ['no slot has a vehicle left', () => Promise.resolve([{ startsAt: '2026-12-20T01:00:00Z', quantity: 2, remainingQuantity: 0 }]), 'Chưa có lịch trống'],
  ] as const)('never labels a card "Đang mở đặt" when %s', async (_case, availability, label) => {
    vi.spyOn(commercialServiceApi, 'exploreCommercialServices').mockResolvedValueOnce({
      page: 1, pageSize: 12, totalCount: 1, totalPages: 1, items: [VEHICLE],
    });
    vi.spyOn(commercialServiceApi, 'getCommercialServiceAvailability').mockImplementation(availability as never);
    render(<CommercialServicesCatalog category="Vehicle" />);
    const [card] = within(await screen.findByRole('list')).getAllByRole('listitem');
    expect(await within(card).findByText(label)).toBeDefined();
    expect(screen.queryByText(/phương tiện đang mở nhận yêu cầu/)).toBeNull();
    expect(within(card).queryByText('Đang mở đặt')).toBeNull();
  });
});
