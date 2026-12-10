import { describe, expect, it } from 'vitest';

import { formatVnd } from '@/features/hotel-service-provider/utils/formatters';

import { buildStayOfferComparison, comparableOffers, countOfferNights } from './stayOfferCompare';
import type { ServiceOffer, StayInquiry } from './stayApi';

function offer(overrides: Partial<ServiceOffer>): ServiceOffer {
  return {
    id: 1,
    stayInquiryId: 1,
    serviceId: 7,
    serviceName: 'Phòng Deluxe',
    startsAtUtc: '2026-12-20T00:00:00Z',
    endsAtUtc: '2026-12-22T00:00:00Z',
    quantity: 1,
    totalPrice: 2_000_000,
    note: null,
    status: 'Open',
    expiresAtUtc: '2026-12-15T10:00:00Z',
    serviceBookingId: null,
    paymentPolicy: 'PayAtVenue',
    depositPercent: null,
    amountDueOnline: 0,
    ...overrides,
  };
}

function inquiry(id: number, facilityName: string, o: ServiceOffer | null): StayInquiry {
  return {
    id,
    facilityName,
    arrival: '2026-12-20',
    departure: '2026-12-22',
    guests: 2,
    contactName: 'QA',
    contact: 'qa@example.test',
    note: null,
    status: 'Replied',
    reply: null,
    offer: o,
  };
}

describe('countOfferNights', () => {
  it('counts whole nights between the offer start and end', () => {
    expect(countOfferNights(offer({}))).toBe(2);
  });

  it('counts at least one night', () => {
    expect(countOfferNights(offer({ endsAtUtc: '2026-12-20T00:00:00Z' }))).toBe(1);
  });
});

describe('comparableOffers', () => {
  it('keeps only inquiries whose offer is still open', () => {
    const items = [
      inquiry(1, 'A', offer({ status: 'Open' })),
      inquiry(2, 'B', offer({ status: 'Expired' })),
      inquiry(3, 'C', offer({ status: 'Withdrawn' })),
      inquiry(4, 'D', offer({ status: 'Accepted' })),
      inquiry(5, 'E', null),
    ];

    expect(comparableOffers(items).map((item) => item.id)).toEqual([1]);
  });
});

describe('buildStayOfferComparison', () => {
  const dear = inquiry(1, 'Khách sạn A', offer({ id: 11, totalPrice: 2_000_000, quantity: 1 }));
  const cheapPerRoom = inquiry(2, 'Khách sạn B', offer({
    id: 12,
    serviceName: 'Phòng Family',
    totalPrice: 2_400_000,
    quantity: 2,
    endsAtUtc: '2026-12-21T00:00:00Z',
    paymentPolicy: 'Deposit',
    depositPercent: 30,
    amountDueOnline: 720_000,
  }));

  it('has one column per hotel with the room type as the subtitle', () => {
    const { columns } = buildStayOfferComparison([dear, cheapPerRoom]);

    expect(columns).toEqual([
      { id: '1', title: 'Khách sạn A', subtitle: 'Phòng Deluxe' },
      { id: '2', title: 'Khách sạn B', subtitle: 'Phòng Family' },
    ]);
  });

  it('marks the lowest total and, separately, the lowest price per room per night', () => {
    const { rows } = buildStayOfferComparison([dear, cheapPerRoom]);
    const total = rows.find((row) => row.label === 'Tổng giá');
    const perNight = rows.find((row) => row.label === 'Giá mỗi phòng mỗi đêm');

    expect(total?.values).toEqual([formatVnd(2_000_000), formatVnd(2_400_000)]);
    expect(total?.bestIndexes).toEqual([0]);
    expect(perNight?.values).toEqual([formatVnd(1_000_000), formatVnd(1_200_000)]);
    // A: 2,000,000 / 1 room / 2 nights = 1,000,000. B: 2,400,000 / 2 rooms / 1 night = 1,200,000.
    expect(perNight?.bestIndexes).toEqual([0]);
  });

  it('can pick a different hotel for the total and for the price per room per night', () => {
    const bigStay = inquiry(3, 'Khách sạn C', offer({ id: 13, totalPrice: 3_000_000, quantity: 1, endsAtUtc: '2026-12-25T00:00:00Z' }));
    const { rows } = buildStayOfferComparison([dear, bigStay]);

    expect(rows.find((row) => row.label === 'Tổng giá')?.bestIndexes).toEqual([0]);
    // C: 3,000,000 / 1 room / 5 nights = 600,000, below A's 1,000,000.
    expect(rows.find((row) => row.label === 'Giá mỗi phòng mỗi đêm')?.bestIndexes).toEqual([1]);
  });

  it('shows rooms and nights, what is paid online, and until when the offer holds', () => {
    const { rows } = buildStayOfferComparison([dear, cheapPerRoom]);
    const byLabel = Object.fromEntries(rows.map((row) => [row.label, row.values]));

    expect(byLabel['Số phòng × số đêm']).toEqual(['1 phòng × 2 đêm', '2 phòng × 1 đêm']);
    expect(byLabel['Thanh toán trực tuyến']).toEqual(['Thanh toán tại chỗ', formatVnd(720_000)]);
    expect(byLabel['Báo giá còn hiệu lực đến']).toHaveLength(2);
  });

  it('explains why the price per room per night is the fair basis', () => {
    expect(buildStayOfferComparison([dear, cheapPerRoom]).note).toContain('mỗi phòng mỗi đêm');
  });
});
