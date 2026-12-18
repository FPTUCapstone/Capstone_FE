import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../stayApi', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../stayApi')>()),
  acceptStayOffer: vi.fn(),
}));
import { acceptStayOffer, StayRequestError, type ServiceOffer } from '../stayApi';
import { TravelerOfferCard } from '../TravelerOfferCard';

const offer = (over: Partial<ServiceOffer> = {}): ServiceOffer => ({
  id: 7, stayInquiryId: 3, serviceId: 9, serviceName: 'Deluxe', startsAtUtc: '2026-12-20T07:00:00Z', endsAtUtc: '2026-12-22T05:00:00Z',
  quantity: 2, totalPrice: 2400000, note: null, status: 'Open', expiresAtUtc: '2026-12-13T07:00:00Z', serviceBookingId: null,
  paymentPolicy: 'Full', depositPercent: null, amountDueOnline: 2400000, ...over,
});
beforeEach(() => { vi.resetAllMocks(); });
afterEach(() => cleanup());

describe('Traveler Web: accepting a hotel offer (TM-231 SB-13)', () => {
  it('accepts only after a confirmation that states the online payment', async () => {
    vi.mocked(acceptStayOffer).mockResolvedValue({ id: 40, requestCode: 'SR-40', status: 'AwaitingPayment' });
    const onChanged = vi.fn();
    render(<TravelerOfferCard offer={offer()} facilityName="Biển Xanh" onChanged={onChanged} />);
    fireEvent.click(screen.getByRole('button', { name: 'Chấp nhận báo giá' }));
    expect(screen.getByText(/bạn thanh toán trực tuyến .*2\.400\.000/)).toBeDefined();
    expect(acceptStayOffer).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Chấp nhận' }));
    await waitFor(() => expect(onChanged).toHaveBeenCalledTimes(1));
    expect(acceptStayOffer).toHaveBeenCalledWith(7);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('explains a withdrawn offer and asks for a reload', async () => {
    vi.mocked(acceptStayOffer).mockRejectedValue(new StayRequestError('x', 409, 'ServiceOffer.NotOpen'));
    const onChanged = vi.fn();
    render(<TravelerOfferCard offer={offer()} facilityName="Biển Xanh" onChanged={onChanged} />);
    fireEvent.click(screen.getByRole('button', { name: 'Chấp nhận báo giá' }));
    fireEvent.click(screen.getByRole('button', { name: 'Chấp nhận' }));
    expect((await screen.findByRole('alert')).textContent).toContain('Cơ sở đã rút hoặc thay báo giá này');
    expect(onChanged).toHaveBeenCalledTimes(1);
  });

  it('links an accepted offer to the actual reservation, and shows no action on a closed one', () => {
    const { rerender } = render(<TravelerOfferCard offer={offer({ status: 'Accepted', serviceBookingId: 40 })} facilityName="Biển Xanh" onChanged={vi.fn()} />);
    expect(screen.getByRole('link', { name: 'Xem trạng thái đặt phòng' }).getAttribute('href')).toBe('/services/requests#service-booking-40');
    rerender(<TravelerOfferCard offer={offer({ status: 'Expired' })} facilityName="Biển Xanh" onChanged={vi.fn()} />);
    expect(screen.queryByRole('button')).toBeNull();
    expect(screen.queryByRole('link')).toBeNull();
  });
});
