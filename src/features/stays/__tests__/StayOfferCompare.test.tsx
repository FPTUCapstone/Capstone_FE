import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { StayRequestList } from '../TravelerStays';
import * as stayApi from '../stayApi';
import type { ServiceOffer, StayInquiry } from '../stayApi';

vi.mock('@/features/auth/session/useWebSession', () => ({
  useWebSession: () => ({
    status: 'authenticated',
    context: { userId: 10, role: 'Traveler', fullName: 'Trần Ngọc Mai', email: 'mai@example.test', accessToken: 'token' },
  }),
}));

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

const inquiries: StayInquiry[] = [
  { ...inquiry(1, 'Khách sạn A', offer({ id: 11, totalPrice: 2_000_000, quantity: 1, fulfilmentLocationLabel: 'Lễ tân tầng 1' })), facilityAddress: '12 Bạch Đằng, Đà Nẵng' },
  { ...inquiry(2, 'Khách sạn B', offer({ id: 12, serviceName: 'Phòng Family', totalPrice: 1_600_000, quantity: 2, endsAtUtc: '2026-12-21T00:00:00Z' })), facilityAddress: '88 Võ Nguyên Giáp, Đà Nẵng' },
  inquiry(3, 'Khách sạn C', null),
  inquiry(4, 'Khách sạn D', offer({ id: 14, status: 'Expired' })),
  inquiry(5, 'Khách sạn E', offer({ id: 15, totalPrice: 5_000_000, quantity: 1, endsAtUtc: '2026-12-23T00:00:00Z' })),
];

describe('Traveler stay requests: comparing hotel offers (TM-249)', () => {
  beforeEach(() => {
    vi.spyOn(stayApi, 'stayRequest').mockResolvedValue(inquiries);
  });
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('offers a compare box only on requests that hold an open offer', async () => {
    render(<StayRequestList />);
    await screen.findByRole('heading', { name: 'Khách sạn A' });

    expect(screen.getByRole('checkbox', { name: 'So sánh báo giá của Khách sạn A' })).toBeTruthy();
    expect(screen.getByRole('checkbox', { name: 'So sánh báo giá của Khách sạn B' })).toBeTruthy();
    expect(screen.queryByRole('checkbox', { name: /Khách sạn C/ })).toBeNull();
    expect(screen.queryByRole('checkbox', { name: /Khách sạn D/ })).toBeNull();
  });

  it('compares two offers and marks the lowest price per room per night', async () => {
    render(<StayRequestList />);
    await screen.findByRole('heading', { name: 'Khách sạn A' });

    fireEvent.click(screen.getByRole('checkbox', { name: 'So sánh báo giá của Khách sạn A' }));
    fireEvent.click(screen.getByRole('checkbox', { name: 'So sánh báo giá của Khách sạn B' }));
    const tray = screen.getByRole('region', { name: 'So sánh giá' });
    expect(tray.textContent).toContain('Đã chọn 2/3 báo giá để so sánh');
    fireEvent.click(within(tray).getByRole('button', { name: 'So sánh' }));

    const dialog = screen.getByRole('dialog', { name: 'So sánh báo giá khách sạn' });
    expect(within(dialog).getByRole('columnheader', { name: /Khách sạn A/ })).toBeTruthy();
    expect(within(dialog).getByRole('columnheader', { name: /Khách sạn B/ })).toBeTruthy();
    expect(within(dialog).getByRole('rowheader', { name: 'Địa điểm' })).toBeTruthy();
    expect(within(dialog).getByText('Lễ tân tầng 1 · 12 Bạch Đằng, Đà Nẵng')).toBeTruthy();
    expect(within(dialog).getByText('88 Võ Nguyên Giáp, Đà Nẵng')).toBeTruthy();
    const perNight = within(dialog).getByRole('rowheader', { name: 'Giá mỗi phòng mỗi đêm' }).closest('tr') as HTMLElement;
    // A: 2,000,000 / 1 room / 2 nights = 1,000,000. B: 1,600,000 / 2 rooms / 1 night = 800,000, the lower one.
    const best = perNight.querySelector('[data-best="true"]') as HTMLElement;
    expect(best.textContent).toContain('800.000');
    expect(perNight.querySelectorAll('[data-best="true"]')).toHaveLength(1);
  });

  it('stops at three offers', async () => {
    vi.spyOn(stayApi, 'stayRequest').mockResolvedValue([
      ...inquiries,
      inquiry(6, 'Khách sạn F', offer({ id: 16 })),
    ]);
    render(<StayRequestList />);
    await screen.findByRole('heading', { name: 'Khách sạn A' });

    for (const name of ['Khách sạn A', 'Khách sạn B', 'Khách sạn E']) {
      fireEvent.click(screen.getByRole('checkbox', { name: `So sánh báo giá của ${name}` }));
    }

    await waitFor(() =>
      expect((screen.getByRole('checkbox', { name: 'So sánh báo giá của Khách sạn F' }) as HTMLInputElement).disabled).toBe(true));
  });
});
