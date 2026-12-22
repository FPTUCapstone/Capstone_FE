import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/features/auth/session/useWebSession', () => ({
  useWebSession: () => ({ status: 'authenticated', context: { userId: 10, role: 'Traveler', fullName: 'Mai', email: 'mai@x.vn', accessToken: 't' } }),
}));
vi.mock('./TravelServicesTabs', () => ({ TravelServicesTabs: () => null }));
vi.mock('./commercialServiceApi', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./commercialServiceApi')>()),
  getCommercialServiceDetail: vi.fn(),
  getCommercialServiceAvailability: vi.fn(),
}));
import { CommercialServiceApiError, getCommercialServiceAvailability, getCommercialServiceDetail, type CommercialServiceDetail } from './commercialServiceApi';
import { CommercialServiceDetailBooking } from './CommercialServiceDetailBooking';

const detail = (over: Partial<CommercialServiceDetail>): CommercialServiceDetail => ({
  id: 5, providerId: 2, category: 'Vehicle', name: 'Honda Vision', providerName: 'Hub xe', description: null, priceAmount: 150000,
  currencyCode: 'VND', priceUnit: 'PerDay', priceIncludesTax: true, refundableDepositAmount: null, capacity: 5, attributes: {},
  coverImageUrl: null, poiId: 1, fulfilmentLocationLabel: null, lastUpdatedAtUtc: '', providerContactEmail: null,
  providerContactPhone: '0905123456', pickupOrArrivalInstructions: null, cancellationPolicySummary: null, ...over,
});
beforeEach(() => { vi.resetAllMocks(); vi.mocked(getCommercialServiceAvailability).mockResolvedValue([]); });
afterEach(() => cleanup());

it('keeps the filtered page and itinerary on return', async () => {
  vi.mocked(getCommercialServiceDetail).mockResolvedValue(detail({}));
  render(<CommercialServiceDetailBooking serviceId={5} itineraryId={4} initialQuery="Vision & A" initialPage={2} />);
  const back = await screen.findByRole('link', { name: /Quay lại danh sách Thuê xe/ });
  expect(back.getAttribute('href')).toBe('/services?category=Vehicle&itineraryId=4&q=Vision+%26+A&page=2');
});

describe('Service detail tells the traveler how the service is paid (TM-231)', () => {
  it.each(['Vehicle', 'Restaurant'])('announces online prepayment and the refund tiers for a prepaid %s', async (category) => {
    vi.mocked(getCommercialServiceDetail).mockResolvedValue(detail({ category, paymentPolicy: 'Full', bookingMode: 'Request' }));
    render(<CommercialServiceDetailBooking serviceId={5} />);
    expect(await screen.findByText('Thanh toán trước toàn bộ qua payOS')).toBeDefined();
    expect(screen.getByText(/từ 48 giờ hoàn 100%/)).toBeDefined();
    expect(screen.queryByText(/thanh toán tiền thuê và đặt cọc|thanh toán theo hóa đơn/)).toBeNull();
  });

  it('does not mislabel a legacy deposit as in-person payment', async () => {
    vi.mocked(getCommercialServiceDetail).mockResolvedValue(detail({ paymentPolicy: 'Deposit', depositPercent: 30, bookingMode: 'Request' }));
    render(<CommercialServiceDetailBooking serviceId={5} />);
    expect(await screen.findByText('Thanh toán trước một phần qua payOS')).toBeDefined();
    expect(screen.getByText(/trả trước 30% qua payOS/)).toBeDefined();
    expect(screen.queryByText('Thanh toán tại chỗ')).toBeNull();
  });

  it('keeps the pay-at-venue wording, also for a backend that sends no policy', async () => {
    vi.mocked(getCommercialServiceDetail).mockResolvedValue(detail({}));
    render(<CommercialServiceDetailBooking serviceId={5} />);
    expect(await screen.findByText('Thanh toán tại chỗ')).toBeDefined();
    expect(screen.queryByText(/từ 48 giờ hoàn 100%/)).toBeNull();
  });

  it('gives the contact instead of a form that the server would refuse', async () => {
    vi.mocked(getCommercialServiceDetail).mockResolvedValue(detail({ paymentPolicy: 'Full', bookingMode: 'ContactOnly' }));
    render(<CommercialServiceDetailBooking serviceId={5} />);
    expect(await screen.findByText('Liên hệ trực tiếp để đặt')).toBeDefined();
    expect(screen.getAllByText('0905123456').length).toBeGreaterThan(0);
    expect(screen.queryByRole('button', { name: 'Gửi yêu cầu thuê xe' })).toBeNull();
  });
});

describe('Service detail explains why a listed service cannot be booked', () => {
  it('does not blame the provider when the booking API does not know the service (404)', async () => {
    vi.mocked(getCommercialServiceDetail).mockResolvedValue(detail({ poiId: null }));
    vi.mocked(getCommercialServiceAvailability).mockRejectedValue(new CommercialServiceApiError('not found', 404, 'ServiceProviderRequest.NotFound'));
    render(<CommercialServiceDetailBooking serviceId={5} />);
    expect(await screen.findByText('Chưa thể đặt dịch vụ này trực tuyến')).toBeDefined();
    expect(screen.queryByText(/Nhà cung cấp vừa đóng lịch/)).toBeNull();
    expect(screen.getByRole('link', { name: /0905123456/ }).getAttribute('href')).toBe('tel:0905123456');
  });

  it('keeps the "temporarily closed" wording for MSG75', async () => {
    vi.mocked(getCommercialServiceDetail).mockResolvedValue(detail({}));
    vi.mocked(getCommercialServiceAvailability).mockRejectedValue(new CommercialServiceApiError('closed', 409, 'MSG75'));
    render(<CommercialServiceDetailBooking serviceId={5} />);
    expect(await screen.findByText('Dịch vụ tạm ngừng nhận yêu cầu')).toBeDefined();
  });

  it('shows vehicle specifications with Vietnamese labels instead of raw keys', async () => {
    vi.mocked(getCommercialServiceDetail).mockResolvedValue(detail({ attributes: { transmission: 'Automatic', seats: 2, licenseRequired: true } }));
    render(<CommercialServiceDetailBooking serviceId={5} />);
    expect(await screen.findByText('Hộp số')).toBeDefined();
    expect(screen.getByText('Tự động')).toBeDefined();
    expect(screen.getByText('Cần GPLX hợp lệ')).toBeDefined();
    expect(screen.queryByText('transmission')).toBeNull();
    expect(screen.queryByText('licenseRequired')).toBeNull();
  });

  it('prefills traveler contact from session, cleans location postcode with Maps link, and toggles quick notes', async () => {
    vi.mocked(getCommercialServiceDetail).mockResolvedValue(
      detail({ fulfilmentLocationLabel: '12 Bạch Đằng, Hải Châu, Đà Nẵng 550000, Việt Nam' }),
    );
    const futureIso = new Date(Date.now() + 5 * 3_600_000).toISOString();
    vi.mocked(getCommercialServiceAvailability).mockResolvedValue([
      { startsAt: futureIso, quantity: 3, remainingQuantity: 3 },
    ]);

    render(<CommercialServiceDetailBooking serviceId={5} />);

    expect(await screen.findByText('12 Bạch Đằng, Hải Châu, Đà Nẵng, Việt Nam')).toBeDefined();
    expect(screen.queryByText(/550000/)).toBeNull();
    expect(screen.getByRole('link', { name: 'Mở Google Maps' }).getAttribute('href')).toContain(
      encodeURIComponent('12 Bạch Đằng, Hải Châu, Đà Nẵng, Việt Nam'),
    );

    expect((document.getElementById('contact-name') as HTMLInputElement).value).toBe('Mai');
    expect((document.getElementById('contact-email') as HTMLInputElement).value).toBe('mai@x.vn');

    const helmetChip = screen.getByRole('button', { name: /Thêm mũ bảo hiểm/ });
    const noteBox = document.getElementById('special-request') as HTMLTextAreaElement;
    const { fireEvent } = await import('@testing-library/react');
    fireEvent.click(helmetChip);
    expect(noteBox.value).toContain('Thêm mũ bảo hiểm');
    fireEvent.click(helmetChip);
    expect(noteBox.value).not.toContain('Thêm mũ bảo hiểm');
  });
});
