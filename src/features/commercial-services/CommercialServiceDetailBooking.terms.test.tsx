import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/features/auth/session/useWebSession', () => ({
  useWebSession: () => ({ status: 'authenticated', context: { userId: 10, role: 'Traveler', fullName: 'Mai', email: 'mai@x.vn', accessToken: 't' } }),
}));
vi.mock('./TravelServicesTabs', () => ({ TravelServicesTabs: () => null }));
vi.mock('./commercialServiceApi', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./commercialServiceApi')>()),
  getCommercialServiceDetail: vi.fn(),
  getCommercialServiceAvailability: vi.fn(),
  submitCommercialBookingRequest: vi.fn(),
}));
import {
  CommercialServiceApiError,
  getCommercialServiceAvailability,
  getCommercialServiceDetail,
  submitCommercialBookingRequest,
  type CommercialServiceDetail,
} from './commercialServiceApi';
import { CommercialServiceDetailBooking } from './CommercialServiceDetailBooking';

// 08:00 on 22/12/2026 in Vietnam.
const NOW = Date.parse('2026-12-22T01:00:00Z');
const restaurant = (over: Partial<CommercialServiceDetail> = {}): CommercialServiceDetail => ({
  id: 5, providerId: 2, category: 'Restaurant', name: 'Bếp Hội An', providerName: 'Bếp', description: null,
  priceAmount: 200000, currencyCode: 'VND', priceUnit: 'PerPerson', priceIncludesTax: true, refundableDepositAmount: null,
  capacity: 20, attributes: {}, coverImageUrl: null, poiId: 1, fulfilmentLocationLabel: null, lastUpdatedAtUtc: '',
  providerContactEmail: null, providerContactPhone: '0905123456', pickupOrArrivalInstructions: null,
  cancellationPolicySummary: 'Miễn phí hủy trước 2 giờ', paymentPolicy: 'PayAtVenue', bookingMode: 'Request', ...over,
});
const slot = (startsAt: string) => ({ startsAt, quantity: 10, remainingQuantity: 10 });

beforeEach(() => {
  vi.resetAllMocks();
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW);
  vi.mocked(getCommercialServiceDetail).mockResolvedValue(restaurant());
  vi.mocked(getCommercialServiceAvailability).mockResolvedValue([
    slot('2026-12-22T01:30:00Z'), // 08:30, less than an hour away
    slot('2026-12-22T05:00:00Z'), // 12:00
  ]);
});
afterEach(() => { vi.useRealTimers(); cleanup(); });

describe('Service booking form follows the TM-253 service terms', () => {
  it('does not offer a start less than an hour away', async () => {
    render(<CommercialServiceDetailBooking serviceId={5} />);
    expect(await screen.findByRole('radio', { name: /12:00/ })).toBeDefined();
    expect(screen.queryByRole('radio', { name: /08:30/ })).toBeNull();
  });

  it('tells by when the provider will answer for the chosen time', async () => {
    render(<CommercialServiceDetailBooking serviceId={5} />);
    fireEvent.click(await screen.findByRole('radio', { name: /12:00/ }));
    expect(screen.getByText(/Đối tác trả lời trước .*11:30/)).toBeDefined();
    expect(screen.queryByText(/tối đa 24 giờ\)/)).toBeNull();
  });

  it('shows the TripMate cancellation table and the provider text only as a note', async () => {
    render(<CommercialServiceDetailBooking serviceId={5} />);
    expect(await screen.findByText('Chính sách hủy của TripMate')).toBeDefined();
    expect(screen.getByText('Lưu ý từ đối tác')).toBeDefined();
    expect(screen.queryByText('Chính sách hủy / thay đổi')).toBeNull();
  });

  it('sends the price the traveler saw and reloads the service when the provider changed it', async () => {
    vi.mocked(submitCommercialBookingRequest).mockRejectedValue(
      new CommercialServiceApiError('Giá dịch vụ vừa thay đổi.', 409, 'ServiceBooking.PriceChanged'));
    render(<CommercialServiceDetailBooking serviceId={5} />);
    fireEvent.click(await screen.findByRole('radio', { name: /12:00/ }));
    fireEvent.change(document.getElementById('contact-name')!, { target: { value: 'Mai' } });
    fireEvent.change(document.getElementById('contact-phone')!, { target: { value: '0905123456' } });
    fireEvent.change(document.getElementById('contact-email')!, { target: { value: 'mai@x.vn' } });
    fireEvent.click(screen.getByRole('button', { name: 'Gửi yêu cầu đặt bàn' }));

    await waitFor(() => expect(submitCommercialBookingRequest).toHaveBeenCalled());
    expect(vi.mocked(submitCommercialBookingRequest).mock.calls[0][1]).toMatchObject({
      expectedPriceAmount: 200000, expectedPriceUnit: 'PerPerson' });
    await waitFor(() => expect(getCommercialServiceDetail).toHaveBeenCalledTimes(2));
  });
});
