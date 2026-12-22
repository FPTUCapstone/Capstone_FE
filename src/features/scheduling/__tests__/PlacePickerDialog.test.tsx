import React from 'react';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { PlacePickerDialog } from '../components/PlacePickerDialog';
import * as placeSearchApi from '../services/placeSearchApi';
import * as stayApi from '@/features/stays/stayApi';

vi.mock('../services/placeSearchApi', async () => {
  const actual = await vi.importActual<typeof import('../services/placeSearchApi')>(
    '../services/placeSearchApi',
  );
  return {
    ...actual,
    searchSelectablePois: vi.fn(),
    searchSelectablePoisPage: vi.fn(),
    isAddressSearchAvailable: vi.fn(() => false),
  };
});

const mockPois: placeSearchApi.SelectablePoi[] = [
  {
    id: 1,
    name: 'Cầu Rồng',
    categoryName: 'Điểm tham quan',
    address: 'Đà Nẵng',
    latitude: 16.061,
    longitude: 108.227,
  },
  {
    id: 2,
    name: 'Bãi biển Mỹ Khê',
    categoryName: 'Bãi biển',
    address: 'Sơn Trà, Đà Nẵng',
    latitude: 16.065,
    longitude: 108.247,
  },
];

describe('PlacePickerDialog', () => {
  const defaultNear = { latitude: 16.054, longitude: 108.202 };

  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(placeSearchApi.searchSelectablePois).mockResolvedValue(mockPois);
  });

  it('locks body scroll on mount and restores on unmount', () => {
    document.body.style.overflow = 'auto';
    const { unmount } = render(
      <PlacePickerDialog
        title="Chọn khu vực khám phá"
        allowAddresses={false}
        near={defaultNear}
        radiusKm={100}
        onSelect={vi.fn()}
        onClose={vi.fn()}
      />,
    );

    expect(document.body.style.overflow).toBe('hidden');

    unmount();
    expect(document.body.style.overflow).toBe('auto');
  });

  it('renders data-lenis-prevent attributes to guard against smooth scroll displacement', () => {
    render(
      <PlacePickerDialog
        title="Chọn khu vực khám phá"
        allowAddresses={false}
        near={defaultNear}
        radiusKm={100}
        onSelect={vi.fn()}
        onClose={vi.fn()}
      />,
    );

    const dialog = screen.getByRole('dialog');
    expect(dialog.getAttribute('data-lenis-prevent')).not.toBeNull();

    const backdrop = dialog.parentElement;
    expect(backdrop?.getAttribute('data-lenis-prevent')).not.toBeNull();
  });

  it('renders distance badge relative to near point', async () => {
    render(
      <PlacePickerDialog
        title="Chọn khu vực khám phá"
        allowAddresses={false}
        near={defaultNear}
        radiusKm={100}
        onSelect={vi.fn()}
        onClose={vi.fn()}
      />,
    );

    const section = await screen.findByRole('region', { name: 'Địa điểm tham quan' });
    expect(within(section).getByText('Cầu Rồng')).toBeDefined();

    // Should display compact distance text
    const distanceBadges = within(section).getAllByText(/^\d+(?:,\d+)?\s*(?:km|m)$/);
    expect(distanceBadges.length).toBe(2);
    expect(distanceBadges[0].textContent).toBe('2,8 km');
    expect(distanceBadges[1].textContent).toBe('5,0 km');
  });

  it('passes near coordinates without radiusKm when radius is unlimited and still displays distance', async () => {
    render(
      <PlacePickerDialog
        title="Thêm địa điểm muốn ghé"
        allowAddresses={false}
        allowFavorites
        near={defaultNear}
        radiusKm={null}
        onSelect={vi.fn()}
        onClose={vi.fn()}
      />,
    );

    const section = await screen.findByRole('region', { name: 'Địa điểm tham quan' });
    expect(vi.mocked(placeSearchApi.searchSelectablePois)).toHaveBeenCalledWith(
      expect.objectContaining({
        near: defaultNear,
        radiusKm: null,
      }),
    );
    expect(screen.queryByText(/Tìm trong/)).toBeNull();
    expect(
      screen.getByText('Không giới hạn khoảng cách · số km tính từ điểm xuất phát'),
    ).toBeDefined();
    expect(within(section).getAllByText(/^\d+(?:,\d+)?\s*(?:km|m)$/).length).toBe(2);
  });

  it('names the centre of the search radius in the header (QA-12)', async () => {
    const { unmount } = render(
      <PlacePickerDialog
        title="Thêm địa điểm muốn ghé"
        allowAddresses={false}
        near={defaultNear}
        radiusKm={2}
        distanceFromLabel="khu vực khám phá"
        onSelect={vi.fn()}
        onClose={vi.fn()}
      />,
    );
    await screen.findByRole('region', { name: 'Địa điểm tham quan' });
    expect(screen.getByText('Tìm trong 2 km quanh khu vực khám phá')).toBeDefined();
    unmount();

    render(
      <PlacePickerDialog
        title="Chọn khu vực khám phá"
        allowAddresses={false}
        near={defaultNear}
        radiusKm={100}
        onSelect={vi.fn()}
        onClose={vi.fn()}
      />,
    );
    await screen.findByRole('region', { name: 'Địa điểm tham quan' });
    expect(screen.getByText('Tìm trong 100 km quanh điểm xuất phát')).toBeDefined();
  });

  it('calls onSelect when a place is chosen', async () => {
    const onSelect = vi.fn();
    render(
      <PlacePickerDialog
        title="Chọn điểm xuất phát"
        allowAddresses={false}
        near={defaultNear}
        radiusKm={10}
        onSelect={onSelect}
        onClose={vi.fn()}
      />,
    );

    const section = await screen.findByRole('region', { name: 'Địa điểm tham quan' });
    const cauRongItem = within(section).getByText('Cầu Rồng');
    fireEvent.click(cauRongItem);

    expect(onSelect).toHaveBeenCalledWith(
      expect.objectContaining({
        label: 'Cầu Rồng',
        latitude: 16.061,
        longitude: 108.227,
      }),
    );
  });

  it('calls onClose when close button or Escape key is pressed', () => {
    const onClose = vi.fn();
    render(
      <PlacePickerDialog
        title="Chọn khu vực khám phá"
        allowAddresses={false}
        near={defaultNear}
        radiusKm={100}
        onSelect={vi.fn()}
        onClose={onClose}
      />,
    );

    fireEvent.click(screen.getByLabelText('Đóng'));
    expect(onClose).toHaveBeenCalledTimes(1);

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(2);
  });

  it('opens directly to Stays tab, picks a stay as starting point, and links to stay detail in new tab', async () => {
    vi.spyOn(stayApi, 'stayRequest').mockResolvedValueOnce([
      {
        poiId: 777,
        name: 'Sala Danang Beach Hotel',
        address: '36 Lâm Hoành, Sơn Trà, Đà Nẵng',
        latitude: 16.064,
        longitude: 108.245,
        description: 'Gần bãi biển Mỹ Khê',
        published: true,
        acceptingRequests: true,
        imageUrl: null,
      },
    ]);

    const onSelect = vi.fn();
    render(
      <PlacePickerDialog
        title="Chọn điểm xuất phát"
        allowAddresses={false}
        allowStays
        initialTab="stays"
        near={defaultNear}
        onSelect={onSelect}
        onClose={vi.fn()}
      />,
    );

    expect(screen.getByRole('tab', { name: /Cơ sở lưu trú/i }).getAttribute('aria-selected')).toBe('true');
    expect(await screen.findByText('Sala Danang Beach Hotel')).toBeDefined();

    const detailLink = screen.getByRole('link', { name: /Xem chi tiết/i });
    expect(detailLink.getAttribute('href')).toBe('/stays/777');
    expect(detailLink.getAttribute('target')).toBe('_blank');

    fireEvent.click(screen.getByRole('button', { name: /Chọn làm điểm đi/i }));
    expect(onSelect).toHaveBeenCalledWith(
      expect.objectContaining({
        label: 'Sala Danang Beach Hotel',
        latitude: 16.064,
        longitude: 108.245,
        stayPoiId: 777,
      }),
    );
  });

  it('favorites tab picks multiple POIs, promotes primary on uncheck, and shows hidden count', async () => {
    const favorites: placeSearchApi.SelectablePoi[] = [
      { id: 101, name: 'Bà Nà', categoryName: 'Theme park', address: null, latitude: 15.9977, longitude: 107.9881 },
      { id: 102, name: 'Cầu Rồng', categoryName: 'Culture', address: null, latitude: 16.0611, longitude: 108.23 },
      { id: 103, name: 'Hội An', categoryName: 'Heritage', address: null, latitude: 15.877, longitude: 108.3261 },
    ];
    vi.mocked(placeSearchApi.searchSelectablePoisPage).mockResolvedValueOnce({
      items: favorites,
      totalCount: 3,
      hiddenFavoriteCount: 1,
    });

    const onConfirmFavorites = vi.fn();
    render(
      <PlacePickerDialog
        title="Chọn khu vực khám phá"
        allowAddresses={false}
        allowFavorites
        isExploration
        near={defaultNear}
        onSelect={vi.fn()}
        onConfirmFavorites={onConfirmFavorites}
        onClose={vi.fn()}
      />,
    );

    fireEvent.click(screen.getByRole('tab', { name: /Yêu thích/i }));

    expect(await screen.findByText('Bà Nà')).toBeDefined();
    expect(screen.getByText(/1 điểm yêu thích bị ẩn/)).toBeDefined();
    expect(vi.mocked(placeSearchApi.searchSelectablePoisPage)).toHaveBeenCalledWith(
      expect.objectContaining({
        favoritesOnly: true,
        near: defaultNear,
      }),
    );

    const baNaCheckbox = screen.getByLabelText(/Bà Nà/);
    const cauRongCheckbox = screen.getByLabelText(/Cầu Rồng/);
    const hoiAnCheckbox = screen.getByLabelText(/Hội An/);

    fireEvent.click(baNaCheckbox);
    expect(screen.getByText('★ Điểm chính')).toBeDefined();

    fireEvent.click(cauRongCheckbox);
    fireEvent.click(hoiAnCheckbox);

    // Uncheck Bà Nà -> Cầu Rồng becomes primary, then re-tick Bà Nà
    fireEvent.click(baNaCheckbox);
    expect(within(cauRongCheckbox.closest('label')!).getByText('★ Điểm chính')).toBeDefined();
    fireEvent.click(baNaCheckbox);

    fireEvent.click(screen.getByRole('button', { name: 'Chọn (3)' }));
    expect(onConfirmFavorites).toHaveBeenCalledWith([favorites[1], favorites[2], favorites[0]]);
  });

  it('favorites tab in mandatory mode disables already selected items and caps at maxSelectableCount', async () => {
    const favorites: placeSearchApi.SelectablePoi[] = [
      { id: 101, name: 'Bà Nà', categoryName: 'Theme park', address: null, latitude: 15.9977, longitude: 107.9881 },
      { id: 102, name: 'Cầu Rồng', categoryName: 'Culture', address: null, latitude: 16.0611, longitude: 108.23 },
      { id: 103, name: 'Hội An', categoryName: 'Heritage', address: null, latitude: 15.877, longitude: 108.3261 },
    ];
    vi.mocked(placeSearchApi.searchSelectablePoisPage).mockResolvedValueOnce({
      items: favorites,
      totalCount: 3,
      hiddenFavoriteCount: 0,
    });

    const onConfirmFavorites = vi.fn();
    render(
      <PlacePickerDialog
        title="Thêm địa điểm muốn ghé"
        allowAddresses={false}
        allowFavorites
        near={defaultNear}
        alreadySelectedIds={[101]}
        maxSelectableCount={1}
        onSelect={vi.fn()}
        onConfirmFavorites={onConfirmFavorites}
        onClose={vi.fn()}
      />,
    );

    fireEvent.click(screen.getByRole('tab', { name: /Yêu thích/i }));
    expect(await screen.findByText('Đã chọn')).toBeDefined();

    expect((screen.getByLabelText(/Bà Nà/) as HTMLInputElement).disabled).toBe(true);
    fireEvent.click(screen.getByLabelText(/Cầu Rồng/));
    expect((screen.getByLabelText(/Hội An/) as HTMLInputElement).disabled).toBe(true);
    expect(screen.getByText(/Tối đa 6 điểm/)).toBeDefined();

    fireEvent.click(screen.getByRole('button', { name: 'Thêm (1)' }));
    expect(onConfirmFavorites).toHaveBeenCalledWith([favorites[1]]);
  });

  it('favorites tab shows network error with retry and empty state', async () => {
    vi.mocked(placeSearchApi.searchSelectablePoisPage)
      .mockRejectedValueOnce(new placeSearchApi.PlaceSearchError('Mạng lỗi'))
      .mockResolvedValueOnce({ items: [], totalCount: 0, hiddenFavoriteCount: 0 });

    render(
      <PlacePickerDialog
        title="Chọn khu vực khám phá"
        allowAddresses={false}
        allowFavorites
        isExploration
        near={defaultNear}
        onSelect={vi.fn()}
        onClose={vi.fn()}
      />,
    );

    fireEvent.click(screen.getByRole('tab', { name: /Yêu thích/i }));
    fireEvent.click(await screen.findByRole('button', { name: 'Thử lại' }));

    expect(
      await screen.findByText('Chưa có địa điểm yêu thích. Bấm ♥ ở trang địa điểm để lưu lại đây.'),
    ).toBeDefined();
  });

  it('favorites tab shows selected count strip and clears all on Bỏ chọn hết', async () => {
    const favorites: placeSearchApi.SelectablePoi[] = [
      { id: 101, name: 'Bà Nà', categoryName: 'Theme park', address: null, latitude: 15.9977, longitude: 107.9881 },
      { id: 102, name: 'Cầu Rồng', categoryName: 'Culture', address: null, latitude: 16.0611, longitude: 108.23 },
    ];
    vi.mocked(placeSearchApi.searchSelectablePoisPage).mockResolvedValueOnce({
      items: favorites,
      totalCount: 2,
      hiddenFavoriteCount: 0,
    });

    render(
      <PlacePickerDialog
        title="Chọn khu vực khám phá"
        allowAddresses={false}
        allowFavorites
        isExploration
        near={defaultNear}
        onSelect={vi.fn()}
        onClose={vi.fn()}
      />,
    );

    fireEvent.click(screen.getByRole('tab', { name: /Yêu thích/i }));
    await screen.findByText('Bà Nà');

    expect(screen.queryByRole('button', { name: 'Bỏ chọn hết' })).toBeNull();

    const baNaCheckbox = screen.getByLabelText(/Bà Nà/) as HTMLInputElement;
    const cauRongCheckbox = screen.getByLabelText(/Cầu Rồng/) as HTMLInputElement;
    fireEvent.click(baNaCheckbox);
    fireEvent.click(cauRongCheckbox);

    expect(screen.getByText(/Đã tích 2\/6 điểm/)).toBeDefined();
    fireEvent.click(screen.getByRole('button', { name: 'Bỏ chọn hết' }));

    expect(baNaCheckbox.checked).toBe(false);
    expect(cauRongCheckbox.checked).toBe(false);
    expect(screen.queryByRole('button', { name: 'Bỏ chọn hết' })).toBeNull();
    expect((screen.getByRole('button', { name: 'Chọn (0)' }) as HTMLButtonElement).disabled).toBe(true);
  });

  it('supports staysOnly mode without tab switcher and uses custom lodging action label and subtitle', async () => {
    vi.spyOn(stayApi, 'stayRequest').mockResolvedValueOnce([
      {
        poiId: 888,
        name: 'Khách sạn Biển Xanh',
        address: '12 Võ Nguyên Giáp, Sơn Trà, Đà Nẵng',
        latitude: 16.062,
        longitude: 108.246,
        description: 'View biển đẹp',
        published: true,
        acceptingRequests: true,
        imageUrl: null,
      },
    ]);

    const onSelect = vi.fn();
    render(
      <PlacePickerDialog
        title="Chọn nơi ở"
        allowAddresses={false}
        staysOnly
        stayActionLabel="Chọn làm nơi ở"
        staySubtitle="Chọn khách sạn hoặc homestay làm nơi ở cho chuyến nhiều ngày."
        near={defaultNear}
        onSelect={onSelect}
        onClose={vi.fn()}
      />,
    );

    expect(screen.queryByRole('tablist')).toBeNull();
    expect(
      screen.getByText('Chọn khách sạn hoặc homestay làm nơi ở cho chuyến nhiều ngày.'),
    ).toBeDefined();
    expect(await screen.findByText('Khách sạn Biển Xanh')).toBeDefined();

    fireEvent.click(screen.getByRole('button', { name: /Chọn làm nơi ở/i }));
    expect(onSelect).toHaveBeenCalledWith(
      expect.objectContaining({
        label: 'Khách sạn Biển Xanh',
        latitude: 16.062,
        longitude: 108.246,
        stayPoiId: 888,
      }),
    );
  });

  it('favorites tab displays dynamic max cap instead of hardcoded 6 when maxTotalCount is provided', async () => {
    const favorites: placeSearchApi.SelectablePoi[] = [
      { id: 201, name: 'Bà Nà', categoryName: 'Theme park', address: null, latitude: 15.9977, longitude: 107.9881 },
      { id: 202, name: 'Cầu Rồng', categoryName: 'Culture', address: null, latitude: 16.0611, longitude: 108.23 },
    ];
    vi.mocked(placeSearchApi.searchSelectablePoisPage).mockResolvedValueOnce({
      items: favorites,
      totalCount: 2,
      hiddenFavoriteCount: 0,
    });

    render(
      <PlacePickerDialog
        title="Thêm địa điểm muốn ghé"
        allowAddresses={false}
        allowFavorites
        near={defaultNear}
        alreadySelectedIds={[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]}
        maxSelectableCount={1}
        maxTotalCount={12}
        onSelect={vi.fn()}
        onConfirmFavorites={vi.fn()}
        onClose={vi.fn()}
      />,
    );

    fireEvent.click(screen.getByRole('tab', { name: /Yêu thích/i }));
    await screen.findByText('Bà Nà');

    fireEvent.click(screen.getByLabelText(/Bà Nà/));
    expect(screen.getByText(/Tối đa 12 điểm/)).toBeDefined();
    expect(screen.queryByText(/Tối đa 6 điểm/)).toBeNull();
  });

  it('renders Option A opening-hours badges (open, amber mismatch without Ngoài giờ text, and closed) in search and favorites', async () => {
    const poisWithHours: placeSearchApi.SelectablePoi[] = [
      {
        id: 11,
        name: 'Ngũ Hành Sơn',
        categoryName: 'Danh thắng',
        address: 'Đà Nẵng',
        latitude: 16.0,
        longitude: 108.26,
        todayOpenTime: '07:00:00',
        todayCloseTime: '17:00:00',
        isClosedToday: false,
      },
      {
        id: 12,
        name: 'Chợ đêm Sơn Trà',
        categoryName: 'Chợ đêm',
        address: 'Sơn Trà, Đà Nẵng',
        latitude: 16.06,
        longitude: 108.23,
        todayOpenTime: '18:00:00',
        todayCloseTime: '23:30:00',
        isClosedToday: false,
      },
      {
        id: 13,
        name: 'Bảo tàng Đồng Đình',
        categoryName: 'Bảo tàng',
        address: 'Sơn Trà, Đà Nẵng',
        latitude: 16.1,
        longitude: 108.28,
        todayOpenTime: null,
        todayCloseTime: null,
        isClosedToday: true,
      },
    ];
    vi.mocked(placeSearchApi.searchSelectablePois).mockResolvedValueOnce(poisWithHours);
    vi.mocked(placeSearchApi.searchSelectablePoisPage).mockResolvedValueOnce({
      items: poisWithHours,
      totalCount: 3,
      hiddenFavoriteCount: 0,
    });

    const { rerender } = render(
      <PlacePickerDialog
        title="Chọn khu vực khám phá"
        allowAddresses={false}
        allowFavorites
        near={defaultNear}
        plannedDays={[{ startTime: '08:00', endTime: '16:00' }]}
        onSelect={vi.fn()}
        onClose={vi.fn()}
      />,
    );

    const searchSection = await screen.findByRole('region', { name: 'Địa điểm tham quan' });
    const openBadge = within(searchSection).getByText('07:00–17:00').closest('[data-tone]');
    const amberBadge = within(searchSection).getByText('18:00–23:30').closest('[data-tone]');
    const closedBadge = within(searchSection).getByText('Đóng cửa').closest('[data-tone]');

    expect(openBadge?.getAttribute('data-tone')).toBe('open');
    expect(amberBadge?.getAttribute('data-tone')).toBe('amber');
    expect(closedBadge?.getAttribute('data-tone')).toBe('closed');
    expect(within(searchSection).queryByText(/Ngoài giờ/i)).toBeNull();

    // Quick open-in-window filter keeps only open items in view.
    fireEvent.click(screen.getByRole('button', { name: /Mở hợp giờ đi/ }));
    expect(within(searchSection).getByText('Ngũ Hành Sơn')).toBeDefined();
    expect(within(searchSection).queryByText('Chợ đêm Sơn Trà')).toBeNull();
    expect(within(searchSection).queryByText('Bảo tàng Đồng Đình')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /Tất cả/ }));

    // Favorites tab should also display the same opening-hours status.
    fireEvent.click(screen.getByRole('tab', { name: /Yêu thích/i }));
    const favOpen = (await screen.findByText('07:00–17:00')).closest('[data-tone]');
    const favAmber = screen.getByText('18:00–23:30').closest('[data-tone]');
    expect(favOpen?.getAttribute('data-tone')).toBe('open');
    expect(favAmber?.getAttribute('data-tone')).toBe('amber');

    // Evening window marks 07:00–17:00 as closed while 18:00–23:30 stays open.
    rerender(
      <PlacePickerDialog
        title="Chọn khu vực khám phá"
        allowAddresses={false}
        allowFavorites
        near={defaultNear}
        plannedDays={[{ startTime: '18:30', endTime: '22:00' }]}
        onSelect={vi.fn()}
        onClose={vi.fn()}
      />,
    );
    fireEvent.click(screen.getByRole('tab', { name: /Tìm kiếm/i }));
    const searchEvening = await screen.findByRole('region', { name: 'Địa điểm tham quan' });
    expect(within(searchEvening).getByText('07:00–17:00 · Đóng').closest('[data-tone]')?.getAttribute('data-tone')).toBe('closed');
    expect(within(searchEvening).getByText('18:00–23:30').closest('[data-tone]')?.getAttribute('data-tone')).toBe('open');
  });

  describe('trip hours, prices and chosen places (QA 2026-12-18)', () => {
    const poi = (id: number, name: string, estimatedVisitCost: number | null) => ({
      id, name, categoryName: 'Museum', address: null, latitude: 16.06, longitude: 108.22,
      todayOpenTime: '17:00:00', todayCloseTime: '23:00:00', isClosedToday: false, estimatedVisitCost,
    });
    const places = [poi(1, 'Chợ đêm', 0), poi(2, 'Bảo tàng', 60000), poi(3, 'Vườn hoa', null)];
    const renderPicker = (props: Partial<React.ComponentProps<typeof PlacePickerDialog>>) => {
      vi.mocked(placeSearchApi.searchSelectablePois).mockResolvedValue(places);
      const onSelect = vi.fn();
      render(
        <PlacePickerDialog title="Chọn" allowAddresses={false} onSelect={onSelect} onClose={vi.fn()} {...props} />,
      );
      return onSelect;
    };

    it('asks for the hours of the trip day in search and favorites (DN-01)', async () => {
      vi.mocked(placeSearchApi.searchSelectablePoisPage).mockResolvedValue({
        items: [], totalCount: 0, hiddenFavoriteCount: 0,
      });
      renderPicker({ allowFavorites: true, visitDate: '2026-12-28' });

      await screen.findByText('Chợ đêm');
      expect(vi.mocked(placeSearchApi.searchSelectablePois)).toHaveBeenCalledWith(
        expect.objectContaining({ visitDate: '2026-12-28' }),
      );
      fireEvent.click(screen.getByRole('tab', { name: /Yêu thích/i }));
      await vi.waitFor(() =>
        expect(vi.mocked(placeSearchApi.searchSelectablePoisPage)).toHaveBeenCalledWith(
          expect.objectContaining({ favoritesOnly: true, visitDate: '2026-12-28' }),
        ),
      );
    });

    it('keeps address suggestions inside Đà Nẵng (DN-04)', async () => {
      vi.mocked(placeSearchApi.isAddressSearchAvailable).mockReturnValue(true);
      const suggest = vi.spyOn(placeSearchApi, 'suggestAddresses').mockResolvedValue([]);
      renderPicker({ allowAddresses: true, initialQuery: 'Hòa Bắc' });

      await vi.waitFor(() =>
        expect(suggest).toHaveBeenCalledWith('Hòa Bắc', expect.any(String), undefined, placeSearchApi.DA_NANG_BBOX),
      );
      vi.mocked(placeSearchApi.isAddressSearchAvailable).mockReturnValue(false);
    });

    it('shows the hours of a multi-day trip and accepts a place that fits one of the days', async () => {
      renderPicker({
        plannedDays: [{ startTime: '08:00', endTime: '16:00' }, { startTime: '09:00', endTime: '21:00' }],
      });

      expect(await screen.findByText('theo từng ngày')).toBeDefined();
      expect((await screen.findAllByText('17:00–23:00'))[0].closest('[data-tone]')?.getAttribute('data-tone')).toBe('open');
      cleanup();

      renderPicker({
        plannedDays: [{ startTime: '09:00', endTime: '18:00' }, { startTime: '09:00', endTime: '18:00' }],
      });
      expect(await screen.findByText('09:00–18:00')).toBeDefined();
    });

    it('shows ticket prices', async () => {
      renderPicker({});
      expect(await screen.findByText('Miễn phí')).toBeDefined();
      expect(screen.getByText('60.000đ')).toBeDefined();
      expect(screen.getByText('Chưa có giá')).toBeDefined();
    });

    it('blocks a chosen place when adding, but lets it become the main place', async () => {
      const onAdd = renderPicker({ chosenPoiIds: [1, 2], primaryPoiId: 1 });
      const chosen = await screen.findByRole('button', { name: /Bảo tàng/ });
      expect(chosen.textContent).toContain('Đã chọn');
      expect(chosen.hasAttribute('disabled')).toBe(true);
      expect(onAdd).not.toHaveBeenCalled();
      cleanup();

      const onChange = renderPicker({ chosenPoiIds: [1, 2], primaryPoiId: 1, isExploration: true });
      expect((await screen.findByRole('button', { name: /Chợ đêm/ })).hasAttribute('disabled')).toBe(true);
      fireEvent.click(screen.getByRole('button', { name: /Bảo tàng/ }));
      expect(onChange).toHaveBeenCalledTimes(1);
    });
  });
});

describe('PlacePickerDialog — emptyHint (QA-08)', () => {
  const HINT = 'Điểm kết thúc cần là địa điểm có trong TripMate.';
  const near = { latitude: 16.054, longitude: 108.202 };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  function renderDialog(emptyHint?: string) {
    return render(
      <PlacePickerDialog
        title="Chọn điểm kết thúc"
        allowAddresses={false}
        near={near}
        radiusKm={100}
        emptyHint={emptyHint}
        onSelect={vi.fn()}
        onClose={vi.fn()}
      />,
    );
  }

  async function searchFor(text: string) {
    fireEvent.change(screen.getByRole('searchbox', { name: 'Tên địa điểm' }), {
      target: { value: text },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Tìm' }));
  }

  it('shows the hint after a typed search finds nothing', async () => {
    vi.mocked(placeSearchApi.searchSelectablePois).mockResolvedValue([]);
    renderDialog(HINT);

    await searchFor('Sân bay Quốc tế Đà Nẵng');

    expect(await screen.findByText('Không có địa điểm phù hợp.')).toBeDefined();
    expect(screen.getByText(HINT)).toBeDefined();
  });

  it('does not show the hint when nothing was typed', async () => {
    vi.mocked(placeSearchApi.searchSelectablePois).mockResolvedValue([]);
    renderDialog(HINT);

    expect(await screen.findByText('Không có địa điểm phù hợp.')).toBeDefined();
    expect(screen.queryByText(HINT)).toBeNull();
  });

  it('does not show the hint when the search has results', async () => {
    vi.mocked(placeSearchApi.searchSelectablePois).mockResolvedValue(mockPois);
    renderDialog(HINT);

    await searchFor('Cầu');

    expect(await screen.findByText('Cầu Rồng')).toBeDefined();
    expect(screen.queryByText(HINT)).toBeNull();
  });

  it('does not show the hint when the search fails', async () => {
    vi.mocked(placeSearchApi.searchSelectablePois).mockRejectedValue(new Error('offline'));
    renderDialog(HINT);

    await searchFor('Sân bay');

    await screen.findByRole('region', { name: 'Địa điểm tham quan' });
    expect(screen.queryByText(HINT)).toBeNull();
  });

  it('never shows a hint when the prop is not given', async () => {
    vi.mocked(placeSearchApi.searchSelectablePois).mockResolvedValue([]);
    renderDialog();

    await searchFor('Sân bay Quốc tế Đà Nẵng');

    expect(await screen.findByText('Không có địa điểm phù hợp.')).toBeDefined();
    expect(screen.queryByText(HINT)).toBeNull();
  });
});
