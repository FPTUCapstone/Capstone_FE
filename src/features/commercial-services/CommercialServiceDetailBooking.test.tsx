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
import { getCommercialServiceAvailability, getCommercialServiceDetail, type CommercialServiceDetail } from './commercialServiceApi';
import { CommercialServiceDetailBooking } from './CommercialServiceDetailBooking';

const detail = (over: Partial<CommercialServiceDetail>): CommercialServiceDetail => ({
  id: 5, providerId: 2, category: 'Vehicle', name: 'Honda Vision', providerName: 'Hub xe', description: null, priceAmount: 150000,
  currencyCode: 'VND', priceUnit: 'PerDay', priceIncludesTax: true, refundableDepositAmount: null, capacity: 5, attributes: {},
  coverImageUrl: null, poiId: 1, fulfilmentLocationLabel: null, lastUpdatedAtUtc: '', providerContactEmail: null,
  providerContactPhone: '0905123456', pickupOrArrivalInstructions: null, cancellationPolicySummary: null, ...over,
});
beforeEach(() => { vi.resetAllMocks(); vi.mocked(getCommercialServiceAvailability).mockResolvedValue([]); });
afterEach(() => cleanup());

describe('Service detail tells the traveler how the service is paid (TM-231)', () => {
  it.each(['Vehicle', 'Restaurant'])('announces online prepayment and the refund tiers for a prepaid %s', async (category) => {
    vi.mocked(getCommercialServiceDetail).mockResolvedValue(detail({ category, paymentPolicy: 'Full', bookingMode: 'Request' }));
    render(<CommercialServiceDetailBooking serviceId={5} />);
    expect(await screen.findByText('Thanh toán trước toàn bộ qua payOS')).toBeDefined();
    expect(screen.getByText(/từ 48 giờ hoàn 100%/)).toBeDefined();
    expect(screen.queryByText(/thanh toán tiền thuê và đặt cọc|thanh toán theo hóa đơn/)).toBeNull();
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
