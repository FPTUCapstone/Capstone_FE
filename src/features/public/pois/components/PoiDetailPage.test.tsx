import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { PoiApiError } from '../types/poi';
import { fetchPoiDetail } from '../services/poiApi';
import { getPoiFavorite, PoiFavoriteError, setPoiFavorite } from '../services/poiFavoriteApi';
import { PoiDetailPage } from './PoiDetailPage';
import * as schedulingApi from '@/features/scheduling/services/schedulingApi';

const back = vi.fn();
const push = vi.fn();

vi.mock('@/components/navigation/PublicNavigation', () => ({
  PublicNavigation: () => <div data-testid="public-navigation" />,
}));

vi.mock('next/navigation', () => ({
  useRouter: () => ({ back, push }),
}));

vi.mock('../services/poiApi', () => ({
  fetchPoiDetail: vi.fn(),
  fetchPois: vi.fn(async () => ({ items: [] })),
}));

vi.mock('../services/poiFavoriteApi', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../services/poiFavoriteApi')>()),
  getPoiFavorite: vi.fn(),
  setPoiFavorite: vi.fn(),
}));

vi.mock('@/features/public/weather/services/weatherForecastApi', () => ({
  getWeatherForecast: vi.fn(async () => ({ current: { temperatureC: 25 } })),
}));

const session = vi.hoisted(() => ({ role: null as string | null }));

vi.mock('@/features/auth/session/useWebSession', () => ({
  useWebSession: () =>
    session.role
      ? { status: 'authenticated', context: { userId: 1, role: session.role } }
      : { status: 'unauthenticated', context: null },
}));

vi.mock('./TripadvisorReviews', () => ({
  TripadvisorReviews: ({ poiId, canTranslate }: { poiId: number; canTranslate?: boolean }) => (
    <div data-testid="tripadvisor-reviews" data-can-translate={String(Boolean(canTranslate))}>{poiId}</div>
  ),
}));

const mockDetail = {
  id: 42,
  name: 'Ngũ Hành Sơn',
  description: 'Quần thể danh thắng nổi tiếng.',
  status: 'Active' as const,
  categoryId: 3,
  categoryName: 'Danh lam & Di sản',
  latitude: 16.00389,
  longitude: 108.26417,
  address: null,
  indoorOutdoor: 'Mixed' as const,
  averageVisitDurationMinutes: 90,
  hasShelter: true,
  scenicScore: null,
  photoRating: null,
  averageRating: 4.8,
  reviewCount: 1420,
  isOpenNow: true,
  openingHours: [
    { dayOfWeek: 0, openTime: null, closeTime: null, isClosed: true },
    { dayOfWeek: 1, openTime: '07:00:00', closeTime: '17:30:00', isClosed: false },
  ],
  photos: [],
  tags: [{ id: 2, name: 'Di tích quốc gia' }],
  createdAtUtc: '2026-09-09T11:20:00Z',
  updatedAtUtc: '2026-09-09T11:20:00Z',
  estimatedVisitCost: null as number | null,
  costKind: null as 'AdmissionTicket' | 'AverageSpend' | null,
};

describe('PoiDetailPage', () => {
  it.each([
    ['https://www.google.com/maps?cid=987', null],
    [null, 'ChIJ_test'],
    [null, null],
  ])('links to no Google Maps page even when the POI stores %s / %s', (googleMapsUrl, googlePlaceId) => {
    const { container } = render(<PoiDetailPage id="42" initialDetail={{ ...mockDetail, googleMapsUrl, googlePlaceId }} />);
    expect(screen.queryByRole('link', { name: /Google Maps/i })).toBeNull();
    expect(Array.from(container.querySelectorAll('a')).some((a) => /google\.[^/]+\/maps|maps\.app\.goo\.gl/.test(a.href))).toBe(false);
  });

  it('scrolls to the Mapbox location card when "Xem khoảng cách" is pressed', () => {
    const scrollIntoView = vi.fn();
    Element.prototype.scrollIntoView = scrollIntoView;
    render(<PoiDetailPage id="42" initialDetail={mockDetail} />);

    fireEvent.click(screen.getByRole('button', { name: 'Xem khoảng cách' }));

    expect(scrollIntoView).toHaveBeenCalledTimes(1);
    expect(scrollIntoView.mock.contexts[0]).toBe(document.getElementById('poi-location'));
  });

  it('keeps location and TripMate feedback in the main column when a guide is absent', async () => {
    render(<PoiDetailPage id="42" initialDetail={mockDetail} />);
    const article = screen.getByRole('heading', { name: 'Giới thiệu địa điểm' }).closest('article')!;
    expect(article.contains(screen.getByRole('heading', { name: 'Vị trí và tọa độ' }))).toBe(true);
    expect(article.contains(screen.getByRole('heading', { name: 'Đánh giá TripMate' }))).toBe(true);
    expect(screen.getByRole('complementary').textContent).toContain('Lập lịch trình cùng địa điểm này');
  });

  it('aborts the old ID and ignores a late response on rapid navigation', async () => {
    let finish!: (data: typeof mockDetail) => void;
    vi.mocked(fetchPoiDetail).mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }))
      .mockResolvedValueOnce({ ...mockDetail, id: 345, name: 'Bãi biển Non Nước' });
    const { rerender } = render(<PoiDetailPage id="42" />);
    const signal = vi.mocked(fetchPoiDetail).mock.calls[0][1];
    rerender(<PoiDetailPage id="345" />);
    expect(signal?.aborted).toBe(true);
    await screen.findByRole('heading', { name: 'Bãi biển Non Nước' });
    await act(async () => finish(mockDetail));
    expect(screen.queryByRole('heading', { name: mockDetail.name })).toBeNull();
  });

  it('does not promise service availability for an all-day catalogue schedule', async () => {
    vi.mocked(fetchPoiDetail).mockResolvedValue({
      ...mockDetail, estimatedVisitCost: 0, categoryId: 68, categoryName: 'Bãi biển', costKind: 'AdmissionTicket',
      openingHours: Array.from({ length: 7 }, (_, dayOfWeek) => ({
        dayOfWeek, openTime: '00:00:00', closeTime: '23:59:00', isClosed: false,
      })),
    });
    render(<PoiDetailPage id="42" />);
    expect(await screen.findByText('Chưa xác minh giờ phục vụ')).toBeTruthy();
    expect(screen.queryByText(/Đang mở cửa/)).toBeNull();
    expect(screen.queryByText('Giá vé')).toBeNull();
  });
  beforeEach(() => {
    session.role = null;
    back.mockClear();
    push.mockClear();
    vi.mocked(fetchPoiDetail).mockReset();
    vi.mocked(fetchPoiDetail).mockResolvedValue(mockDetail);
    vi.mocked(getPoiFavorite).mockReset();
    vi.mocked(getPoiFavorite).mockResolvedValue({ poiId: 42, isFavorite: false });
  });

  it('keeps all six photos, groups duplicate captions and shows fractional TripMate stars', async () => {
    vi.mocked(fetchPoiDetail).mockResolvedValue({
      ...mockDetail, averageRating: 4.5, reviewCount: 2,
      photos: Array.from({ length: 6 }, (_, id) => ({ id, url: 'https://example.org/' + id, caption: mockDetail.name, sortOrder: id })),
    });
    render(<PoiDetailPage id="42" />);
    const open = await screen.findByRole('button', { name: 'Xem tất cả 6 ảnh' });
    expect(screen.queryByRole('list', { name: 'Nguồn ảnh' })).toBeNull();
    expect(screen.getByLabelText('TripMate 4,5 trên 5 sao')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Xem khoảng cách' })).toBeTruthy();
    fireEvent.click(open);
    expect(screen.getByRole('dialog')).toBeTruthy();
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.activeElement).toBe(open);
  });

  it('uses the public metadata fetch without fetching the same POI again', async () => {
    render(<PoiDetailPage id="42" initialDetail={mockDetail} />);
    expect(await screen.findByRole('heading', { name: mockDetail.name })).toBeTruthy();
    expect(fetchPoiDetail).not.toHaveBeenCalled();
  });

  it('renders verified detail fields and nullable fallbacks', async () => {
    render(<PoiDetailPage id="42" />);

    expect(await screen.findByRole('heading', { name: 'Ngũ Hành Sơn' })).toBeTruthy();
    expect(screen.getAllByText('Địa chỉ đang được cập nhật')).toHaveLength(2);
    expect(screen.getByText('Di tích quốc gia')).toBeTruthy();
    expect(screen.queryByText(/Scenic/i)).toBeNull();
    expect(screen.getByText(/^Chủ nhật/).parentElement?.textContent).toContain('Đóng cửa');
    expect(screen.getByText(/^Thứ hai/).parentElement?.textContent).toContain('07:00–17:30');
  });

  it('replaces the UAT sample description with an updating notice', async () => {
    vi.mocked(fetchPoiDetail).mockResolvedValue({
      ...mockDetail,
      description: 'Công viên Châu Á - Asia Park – điểm tham quan mẫu dùng cho UAT TripMate khu vực Đà Nẵng.',
    });
    render(<PoiDetailPage id="42" />);

    expect(await screen.findByText('Mô tả địa điểm đang được cập nhật.')).toBeTruthy();
    expect(screen.queryByText(/UAT TripMate/)).toBeNull();
  });

  it('shows the updating notice when the place has no description', async () => {
    vi.mocked(fetchPoiDetail).mockResolvedValue({ ...mockDetail, description: null });
    render(<PoiDetailPage id="42" />);

    expect(await screen.findByText('Mô tả địa điểm đang được cập nhật.')).toBeTruthy();
  });

  it('shows the visit tips with their line breaks, and no tips block when there are none', async () => {
    vi.mocked(fetchPoiDetail).mockResolvedValue({ ...mockDetail, visitTips: 'Đi buổi sáng.\nMang giày bám.' });
    const { unmount } = render(<PoiDetailPage id="42" />);

    const heading = await screen.findByRole('heading', { name: 'Mẹo tham quan' });
    expect(heading.parentElement?.textContent).toContain('Đi buổi sáng.\nMang giày bám.');
    unmount();

    vi.mocked(fetchPoiDetail).mockResolvedValue({ ...mockDetail, visitTips: null });
    render(<PoiDetailPage id="42" />);
    await screen.findByRole('heading', { name: 'Ngũ Hành Sơn' });
    expect(screen.queryByRole('heading', { name: 'Mẹo tham quan' })).toBeNull();
  });

  it('says the hours are unknown instead of closed when none are recorded', async () => {
    vi.mocked(fetchPoiDetail).mockResolvedValue({ ...mockDetail, isOpenNow: false, openingHours: [] });
    render(<PoiDetailPage id="42" />);

    expect(await screen.findByText('Chưa có giờ mở cửa')).toBeTruthy();
    expect(screen.getByText(/Chưa có thông tin giờ mở cửa/)).toBeTruthy();
    expect(screen.queryByText(/Đang đóng cửa/)).toBeNull();
    expect(screen.queryByText('Đóng cửa')).toBeNull();
  });

  it('keeps a real description', async () => {
    render(<PoiDetailPage id="42" />);

    expect(await screen.findByText('Quần thể danh thắng nổi tiếng.')).toBeTruthy();
    expect(screen.queryByText('Mô tả địa điểm đang được cập nhật.')).toBeNull();
  });

  it('credits each shown photo with its caption and skips photos without one', async () => {
    vi.mocked(fetchPoiDetail).mockResolvedValue({
      ...mockDetail,
      photos: [
        { id: 1, url: 'https://example.test/a.jpg', caption: 'Núi Thủy Sơn — Ảnh: Chainwit., CC BY 4.0 (Wikimedia Commons)', sortOrder: 0 },
        { id: 2, url: 'https://example.test/b.jpg', caption: null, sortOrder: 1 },
      ],
    });
    render(<PoiDetailPage id="42" />);

    const credits = await screen.findByRole('list', { name: 'Nguồn ảnh' });
    expect(credits.querySelectorAll('li')).toHaveLength(1);
    expect(credits.textContent).toContain('Ảnh: Chainwit., CC BY 4.0 (Wikimedia Commons)');
    // UAT A1: the label is visible text, not only the list's accessible name.
    expect(screen.getByText('Nguồn ảnh', { selector: 'p' })).toBeTruthy();
  });

  it('shows only the real photos next to the main one, without "Đang cập nhật ảnh" tiles', async () => {
    vi.mocked(fetchPoiDetail).mockResolvedValue({
      ...mockDetail,
      photos: [1, 2, 3].map((id) => ({ id, url: `https://example.test/${id}.jpg`, caption: null, sortOrder: id })),
    });
    render(<PoiDetailPage id="42" />);

    const thumbnails = await screen.findByTestId('poi-thumbnails');
    expect(thumbnails.children).toHaveLength(2);
    expect(screen.queryByText('Đang cập nhật ảnh')).toBeNull();
  });

  it('uses the category placeholder, not the generic one, when the place has no photo (UAT A2)', async () => {
    vi.mocked(fetchPoiDetail).mockResolvedValue({ ...mockDetail, categoryName: 'Food & Drink', photos: [] });
    render(<PoiDetailPage id="42" />);

    const placeholder = await screen.findByRole('img', { name: /Chưa cập nhật ảnh cho/ });
    expect(placeholder.textContent).toContain('Ẩm thực');
    expect(placeholder.textContent).not.toContain('Đang cập nhật ảnh');
  });

  it('shows no photo credit list when the place has no photo', async () => {
    render(<PoiDetailPage id="42" />);
    await screen.findByRole('heading', { name: 'Ngũ Hành Sơn' });

    expect(screen.queryByRole('list', { name: 'Nguồn ảnh' })).toBeNull();
  });

  it('shows Vietnamese labels for English catalogue tags and keeps other tags as they are', async () => {
    vi.mocked(fetchPoiDetail).mockResolvedValue({
      ...mockDetail,
      tags: [{ id: 1, name: 'heritage' }, { id: 2, name: 'Di tích quốc gia' }],
    });
    render(<PoiDetailPage id="42" />);

    expect(await screen.findByText('Di sản')).toBeTruthy();
    expect(screen.getByText('Di tích quốc gia')).toBeTruthy();
    expect(screen.queryByText('heritage')).toBeNull();
  });

  it('warns that the opening hours are not verified only when the backend says so', async () => {
    vi.mocked(fetchPoiDetail).mockResolvedValue({ ...mockDetail, isVerified: false });
    const view = render(<PoiDetailPage id="42" />);
    expect(await screen.findByText('Giờ mở cửa chưa được xác minh')).toBeTruthy();
    view.unmount();

    vi.mocked(fetchPoiDetail).mockResolvedValue({ ...mockDetail, isVerified: true });
    const verified = render(<PoiDetailPage id="42" />);
    await screen.findByRole('heading', { name: 'Ngũ Hành Sơn' });
    expect(screen.queryByText('Giờ mở cửa chưa được xác minh')).toBeNull();
    verified.unmount();

    vi.mocked(fetchPoiDetail).mockResolvedValue(mockDetail);
    render(<PoiDetailPage id="42" />);
    await screen.findByRole('heading', { name: 'Ngũ Hành Sơn' });
    expect(screen.queryByText('Giờ mở cửa chưa được xác minh')).toBeNull();
  });

  it('shows the lunch break, the break state and the upcoming special days (UC-52 batch D)', async () => {
    vi.mocked(fetchPoiDetail).mockResolvedValue({
      ...mockDetail,
      isOpenNow: false,
      isOnBreakNow: true,
      openingHours: [0, 1, 2, 3, 4, 5, 6].map((dayOfWeek) => ({ dayOfWeek, openTime: '07:30:00', closeTime: '17:00:00', isClosed: false })),
      openingBreaks: [0, 1, 2, 3, 4, 5, 6].map((dayOfWeek) => ({ dayOfWeek, breakStart: '11:30:00', breakEnd: '13:30:00' })),
      upcomingOpeningExceptions: [{ date: '2027-02-06', isClosed: true, openTime: null, closeTime: null, note: 'Tết' }],
    });
    render(<PoiDetailPage id="42" />);

    expect(await screen.findByText('◐ Đang nghỉ trưa')).toBeTruthy();
    expect(screen.getAllByText('07:30–11:30, 13:30–17:00').length).toBe(7);
    expect(screen.getByText('Lịch nghỉ đặc biệt')).toBeTruthy();
    expect(screen.getByText('06/02/2027')).toBeTruthy();
    expect(screen.getByText(/Đóng cửa · Tết/)).toBeTruthy();
  });

  it('labels estimated opening hours only when the backend says so (UC-52 batch C)', async () => {
    vi.mocked(fetchPoiDetail).mockResolvedValue({ ...mockDetail, openingHoursStatus: 'Estimated' });
    const view = render(<PoiDetailPage id="42" />);
    expect(await screen.findByText(/Giờ mở cửa ước tính/)).toBeTruthy();
    view.unmount();

    vi.mocked(fetchPoiDetail).mockResolvedValue({ ...mockDetail, openingHoursStatus: 'Verified' });
    render(<PoiDetailPage id="42" />);
    await screen.findByRole('heading', { name: 'Ngũ Hành Sơn' });
    expect(screen.queryByText(/Giờ mở cửa ước tính/)).toBeNull();
  });

  it('shows the Vietnamese label for an English catalogue category and says "danh mục"', async () => {
    vi.mocked(fetchPoiDetail).mockResolvedValue({ ...mockDetail, categoryName: 'Theme park' });
    render(<PoiDetailPage id="42" />);

    // Shown on the category chip and on the no-photo placeholder.
    expect((await screen.findAllByText('Công viên chủ đề')).length).toBeGreaterThan(0);
    expect(screen.queryByText('Theme park')).toBeNull();
    expect(document.body.textContent).not.toMatch(/catalogue/i);
  });

  it('shows the expected price with its meaning (Review 2, D1)', async () => {
    vi.mocked(fetchPoiDetail).mockResolvedValue({ ...mockDetail, estimatedVisitCost: 40000, costKind: 'AdmissionTicket' });
    render(<PoiDetailPage id="42" />);

    expect(await screen.findByText('Giá vé dự kiến: 40.000 VNĐ/người')).toBeTruthy();
  });

  it('says the price is unknown rather than free when it is missing', async () => {
    vi.mocked(fetchPoiDetail).mockResolvedValue({ ...mockDetail, estimatedVisitCost: null, costKind: null });
    render(<PoiDetailPage id="42" />);

    expect(await screen.findByText('Chưa có thông tin')).toBeTruthy();
    expect(screen.queryByText('Miễn phí')).toBeNull();
  });

  it('shows Tripadvisor reviews to every visitor and lets only a Traveler translate them', async () => {
    session.role = 'Traveler';
    const { unmount } = render(<PoiDetailPage id="42" />);
    const forTraveler = await screen.findByTestId('tripadvisor-reviews');
    expect(forTraveler.textContent).toBe('42');
    expect(forTraveler.dataset.canTranslate).toBe('true');
    unmount();

    session.role = null;
    render(<PoiDetailPage id="42" />);
    const forGuest = await screen.findByTestId('tripadvisor-reviews');
    expect(forGuest.textContent).toBe('42');
    expect(forGuest.dataset.canTranslate).toBe('false');
  });

  it('shows the contact card with a dialable phone and an https website link', async () => {
    vi.mocked(fetchPoiDetail).mockResolvedValue({
      ...mockDetail,
      phoneNumber: '0236 3616 226',
      websiteUrl: 'https://madamelan.vn/',
    });
    render(<PoiDetailPage id="42" />);

    expect(await screen.findByRole('heading', { name: 'Liên hệ' })).toBeTruthy();
    expect(screen.getByRole('link', { name: '0236 3616 226' }).getAttribute('href')).toBe('tel:02363616226');
    const website = screen.getByRole('link', { name: 'madamelan.vn' });
    expect(website.getAttribute('href')).toBe('https://madamelan.vn/');
    expect(website.getAttribute('rel')).toContain('noopener');
  });

  it('shows a non-https website as text and hides the contact card when there is no contact', async () => {
    vi.mocked(fetchPoiDetail).mockResolvedValue({ ...mockDetail, phoneNumber: null, websiteUrl: 'http://example.vn' });
    const view = render(<PoiDetailPage id="42" />);
    expect(await screen.findByText('example.vn')).toBeTruthy();
    expect(screen.queryByRole('link', { name: 'example.vn' })).toBeNull();
    view.unmount();

    vi.mocked(fetchPoiDetail).mockResolvedValue(mockDetail);
    render(<PoiDetailPage id="42" />);
    await screen.findByRole('heading', { name: 'Ngũ Hành Sơn' });
    expect(screen.queryByRole('heading', { name: 'Liên hệ' })).toBeNull();
  });

  it('rejects an invalid route id without requesting detail data', async () => {
    render(<PoiDetailPage id="abc" />);
    expect(await screen.findByText('Liên kết địa điểm không hợp lệ')).toBeTruthy();
    expect(fetchPoiDetail).not.toHaveBeenCalled();
  });

  it('renders 404 state when POI is not found or inactive', async () => {
    vi.mocked(fetchPoiDetail).mockRejectedValue(
      new PoiApiError('Not Found', 404, {
        status: 404,
        title: 'Poi.NotFound',
        errorCode: 'Poi.NotFound',
      }),
    );

    render(<PoiDetailPage id="999" />);
    expect(await screen.findByText('Địa điểm không tồn tại hoặc đã đóng')).toBeTruthy();
  });

  it('renders network error state on fetch failure and allows retry', async () => {
    vi.mocked(fetchPoiDetail)
      .mockRejectedValueOnce(new Error('Network error'))
      .mockResolvedValueOnce(mockDetail);

    render(<PoiDetailPage id="42" />);
    expect(await screen.findByText('Không thể tải thông tin địa điểm')).toBeTruthy();

    const retryBtn = screen.getByRole('button', { name: 'Thử lại' });
    fireEvent.click(retryBtn);

    expect(await screen.findByRole('heading', { name: 'Ngũ Hành Sơn' })).toBeTruthy();
  });

  it('navigates back when clicking the back button', async () => {
    vi.spyOn(window.history, 'length', 'get').mockReturnValue(2);
    render(<PoiDetailPage id="42" />);
    await screen.findByRole('heading', { name: 'Ngũ Hành Sơn' });

    const backBtn = screen.getByRole('button', { name: /Quay lại/i });
    fireEvent.click(backBtn);
    expect(back).toHaveBeenCalled();
  });
  it('tells a Traveler how to take this place into planning', async () => {
    session.role = 'Traveler';
    render(<PoiDetailPage id="42" />);

    expect(await screen.findByText(/chọn nó ở tab "Yêu thích"/)).toBeTruthy();
  });

  it('does not mention the heart to a visitor who has no heart button', async () => {
    render(<PoiDetailPage id="42" />);

    await screen.findByText('Lập lịch trình cùng địa điểm này');
    expect(screen.queryByText(/chọn nó ở tab "Yêu thích"/)).toBeNull();
  });

  it('renders Mapbox geographic map and itinerary reservation card', async () => {
    render(<PoiDetailPage id="42" />);
    await screen.findByRole('heading', { name: 'Ngũ Hành Sơn' });

    expect(screen.getByText('Bản đồ vị trí (Mapbox)')).toBeTruthy();
    expect(screen.getByText('16.003890, 108.264170')).toBeTruthy();
    expect(screen.getByText('Lập lịch trình cùng địa điểm này')).toBeTruthy();
    expect(screen.getByRole('link', { name: /Lập lịch trình/i }).getAttribute('href')).toBe('/plan');
    expect(screen.queryByRole('button', { name: 'Thêm vào lịch trình' })).toBeNull();
  });

  it('hides the itinerary planning CTA card for authenticated non-Traveler roles', async () => {
    session.role = 'TourOperator';
    try {
      render(<PoiDetailPage id="42" />);
      await screen.findByRole('heading', { name: 'Ngũ Hành Sơn' });
      expect(screen.queryByText('Lập lịch trình cùng địa điểm này')).toBeNull();
      expect(screen.queryByRole('link', { name: /Lập lịch trình/i })).toBeNull();
    } finally {
      session.role = null;
    }
  });

  it('adds the POI to the selected editable itinerary and opens the saved version', async () => {
    session.role = 'Traveler';
    const summary = {
      itineraryId: 51, schedulingRequestId: 1, title: 'Chuyến Đà Nẵng', version: 1,
      status: 'Draft', validFrom: null, validTo: null, canManage: true, stopCount: 1,
      openNavigationSessionId: null,
    };
    const list = vi.spyOn(schedulingApi, 'listMyItineraries').mockResolvedValue({
      items: [summary, { ...summary, itineraryId: 52, title: 'Được chia sẻ', canManage: false }],
      page: 1, pageSize: 20, totalCount: 2,
    });
    const detail = {
      itineraryId: 51, schedulingRequestId: 1, canManage: true, isNavigationInProgress: false,
      items: [{ kind: 'Visit', poiId: 11 }],
    } as Awaited<ReturnType<typeof schedulingApi.getItineraryById>>;
    const load = vi.spyOn(schedulingApi, 'getItineraryById').mockResolvedValue(detail);
    const save = vi.spyOn(schedulingApi, 'updateItineraryStops').mockResolvedValue({ ...detail, itineraryId: 53 });
    try {
      render(<PoiDetailPage id="42" />);
      fireEvent.click(await screen.findByRole('button', { name: 'Thêm vào lịch trình' }));
      expect(await screen.findByRole('option', { name: 'Chuyến Đà Nẵng' })).toBeTruthy();
      expect(screen.queryByRole('option', { name: 'Được chia sẻ' })).toBeNull();
      fireEvent.change(screen.getByRole('combobox', { name: 'Chọn lịch trình' }), { target: { value: '51' } });
      fireEvent.click(screen.getByRole('button', { name: 'Lưu địa điểm' }));
      expect((await screen.findByRole('link', { name: 'Xem lịch trình đã cập nhật' })).getAttribute('href')).toBe('/itinerary/53');
      expect(save).toHaveBeenCalledWith(51, [{ poiId: 11 }, { poiId: 42 }], { accessToken: undefined, requireCurrentVersion: true });
    } finally {
      session.role = null;
      list.mockRestore();
      load.mockRestore();
      save.mockRestore();
    }
  });

  it('copies coordinates to clipboard when copy button is clicked', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.assign(navigator, {
      clipboard: { writeText },
    });

    render(<PoiDetailPage id="42" />);
    await screen.findByRole('heading', { name: 'Ngũ Hành Sơn' });

    const copyBtn = screen.getByRole('button', { name: 'Sao chép tọa độ' });
    fireEvent.click(copyBtn);

    expect(writeText).toHaveBeenCalledWith('16.003890, 108.264170');
  });
});

describe('PoiDetailPage favorite heart (UC-10 feedback, D12)', () => {
  const SAVE_FAILED = 'Chưa lưu được yêu thích. Vui lòng thử lại.';

  beforeEach(() => {
    session.role = 'Traveler';
    vi.mocked(fetchPoiDetail).mockReset();
    vi.mocked(fetchPoiDetail).mockResolvedValue(mockDetail);
    vi.mocked(getPoiFavorite).mockReset();
    vi.mocked(getPoiFavorite).mockResolvedValue({ poiId: 42, isFavorite: false });
    vi.mocked(setPoiFavorite).mockReset();
  });

  afterEach(() => {
    session.role = null;
  });

  async function renderLoaded() {
    render(<PoiDetailPage id="42" />);
    await screen.findByRole('heading', { name: 'Ngũ Hành Sơn' });
  }

  it.each([null, 'TourOperator', 'Admin'])('shows no heart and asks nothing for role %s', async (role) => {
    session.role = role;
    await renderLoaded();

    expect(screen.queryByRole('button', { name: /yêu thích/i })).toBeNull();
    expect(getPoiFavorite).not.toHaveBeenCalled();
  });

  it('shows the heart off for a place the traveler has not marked', async () => {
    await renderLoaded();

    const heart = screen.getByRole('button', { name: 'Yêu thích' });
    expect(heart.getAttribute('aria-pressed')).toBe('false');
    await waitFor(() => expect(getPoiFavorite).toHaveBeenCalledWith(42, expect.objectContaining({ signal: expect.any(AbortSignal) })));
  });

  it('shows the heart on for a place the traveler already marked', async () => {
    vi.mocked(getPoiFavorite).mockResolvedValue({ poiId: 42, isFavorite: true });
    await renderLoaded();

    const heart = await screen.findByRole('button', { name: 'Bỏ yêu thích' });
    expect(heart.getAttribute('aria-pressed')).toBe('true');
  });

  it('turns the favorite on before the server answers and keeps it on success', async () => {
    let answer: (value: { poiId: number; isFavorite: boolean }) => void = () => {};
    vi.mocked(setPoiFavorite).mockReturnValueOnce(new Promise((resolve) => (answer = resolve)));
    await renderLoaded();

    fireEvent.click(screen.getByRole('button', { name: 'Yêu thích' }));

    expect(screen.getByRole('button', { name: 'Bỏ yêu thích' }).getAttribute('aria-pressed')).toBe('true');
    expect(setPoiFavorite).toHaveBeenCalledWith(42, true);

    await act(async () => {
      answer({ poiId: 42, isFavorite: true });
    });
    expect(screen.getByRole('button', { name: 'Bỏ yêu thích' }).getAttribute('aria-pressed')).toBe('true');
    expect(screen.queryByText(SAVE_FAILED)).toBeNull();
  });

  it('ignores another click while the first one is still being saved', async () => {
    vi.mocked(setPoiFavorite).mockReturnValueOnce(new Promise(() => {}));
    await renderLoaded();

    fireEvent.click(screen.getByRole('button', { name: 'Yêu thích' }));
    fireEvent.click(screen.getByRole('button', { name: 'Bỏ yêu thích' }));

    expect(setPoiFavorite).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('button', { name: 'Bỏ yêu thích' }).getAttribute('aria-pressed')).toBe('true');
  });

  it('turns the favorite off', async () => {
    vi.mocked(getPoiFavorite).mockResolvedValue({ poiId: 42, isFavorite: true });
    vi.mocked(setPoiFavorite).mockResolvedValueOnce({ poiId: 42, isFavorite: false });
    await renderLoaded();

    fireEvent.click(await screen.findByRole('button', { name: 'Bỏ yêu thích' }));

    expect(screen.getByRole('button', { name: 'Yêu thích' }).getAttribute('aria-pressed')).toBe('false');
    expect(setPoiFavorite).toHaveBeenCalledWith(42, false);
    await act(async () => {});
    expect(screen.getByRole('button', { name: 'Yêu thích' })).toBeTruthy();
    expect(screen.queryByText(SAVE_FAILED)).toBeNull();
  });

  it('rolls the heart back and says so when turning it on fails', async () => {
    vi.mocked(setPoiFavorite).mockRejectedValueOnce(new PoiFavoriteError('server down', 500));
    await renderLoaded();

    fireEvent.click(screen.getByRole('button', { name: 'Yêu thích' }));

    expect(await screen.findByText(SAVE_FAILED)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Yêu thích' }).getAttribute('aria-pressed')).toBe('false');
    expect(screen.queryByRole('button', { name: 'Bỏ yêu thích' })).toBeNull();
  });

  it('rolls the heart back when turning it off fails, and clears the message on the next try', async () => {
    vi.mocked(getPoiFavorite).mockResolvedValue({ poiId: 42, isFavorite: true });
    vi.mocked(setPoiFavorite)
      .mockRejectedValueOnce(new PoiFavoriteError('unreachable', 0))
      .mockResolvedValueOnce({ poiId: 42, isFavorite: false });
    await renderLoaded();

    fireEvent.click(await screen.findByRole('button', { name: 'Bỏ yêu thích' }));

    expect(await screen.findByText(SAVE_FAILED)).toBeTruthy();
    const heart = screen.getByRole('button', { name: 'Bỏ yêu thích' });
    expect(heart.getAttribute('aria-pressed')).toBe('true');

    fireEvent.click(heart);

    expect(await screen.findByRole('button', { name: 'Yêu thích' })).toBeTruthy();
    expect(screen.queryByText(SAVE_FAILED)).toBeNull();
  });

  it('leaves the heart off and the page intact when the state cannot be loaded', async () => {
    vi.mocked(getPoiFavorite).mockRejectedValue(new PoiFavoriteError('unauthorized', 401));
    await renderLoaded();
    await act(async () => {});

    expect(getPoiFavorite).toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Yêu thích' }).getAttribute('aria-pressed')).toBe('false');
    expect(screen.getByRole('heading', { name: 'Ngũ Hành Sơn' })).toBeTruthy();
    expect(screen.queryByText(SAVE_FAILED)).toBeNull();
  });

  it('does not let a late first load undo what the traveler just chose', async () => {
    let answerLoad: (value: { poiId: number; isFavorite: boolean }) => void = () => {};
    vi.mocked(getPoiFavorite).mockReturnValue(new Promise((resolve) => (answerLoad = resolve)));
    vi.mocked(setPoiFavorite).mockResolvedValueOnce({ poiId: 42, isFavorite: true });
    await renderLoaded();

    fireEvent.click(screen.getByRole('button', { name: 'Yêu thích' }));
    await act(async () => {
      answerLoad({ poiId: 42, isFavorite: false });
    });

    expect(screen.getByRole('button', { name: 'Bỏ yêu thích' }).getAttribute('aria-pressed')).toBe('true');
  });
});
