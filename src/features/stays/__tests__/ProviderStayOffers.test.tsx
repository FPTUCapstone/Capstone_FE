import React from 'react';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ProviderStays } from '../ProviderStays';
import type { ServiceOffer, StayInquiry } from '../stayApi';

vi.mock('@/features/auth/session/useWebSession', () => ({
  useWebSession: () => ({ status: 'authenticated', context: { userId: 20, role: 'ServiceProvider', fullName: 'Hotel', email: 'h@x.vn', accessToken: 't' } }),
}));

const inquiry = (over: Partial<StayInquiry> = {}): StayInquiry => ({
  id: 148, poiId: 367, facilityName: 'Phố Cổ Riverside', itineraryId: null, arrival: '2026-12-20', departure: '2026-12-22', guests: 2,
  contactName: 'Trần Ngọc Mai', contact: '0905678234', note: null, status: 'Sent', reply: null, offer: null, ...over,
});
const offer = (over: Partial<ServiceOffer> = {}): ServiceOffer => ({
  id: 9, stayInquiryId: 148, serviceId: 5, serviceName: 'Deluxe', startsAtUtc: '2026-12-20T07:00:00Z', endsAtUtc: '2026-12-22T05:00:00Z',
  quantity: 2, totalPrice: 2400000, note: null, status: 'Open', expiresAtUtc: '2026-12-11T03:00:00Z', serviceBookingId: null,
  paymentPolicy: 'Full', depositPercent: null, amountDueOnline: 2400000, ...over,
});
const room = (over: Record<string, unknown> = {}) => ({
  id: 5, poiId: 367, poiName: 'Phố Cổ Riverside', name: 'Deluxe', category: 'Hotel', priceAmount: 1200000, capacity: 3, availabilityStatus: 'Available', ...over,
});

type Reply = { status?: number; body: unknown };
let inquiries: StayInquiry[];
let rooms: unknown;
let roomsStatus = 200;
let onPost: (url: string, body: unknown) => Reply | undefined;
let calls: Array<{ url: string; method: string; body: unknown }>;

beforeEach(() => {
  calls = [];
  inquiries = [inquiry()];
  rooms = [room(), room({ id: 6, name: 'Suite', availabilityStatus: 'Unavailable' }), room({ id: 7, name: 'Phòng cơ sở khác', poiId: 999 })];
  roomsStatus = 200;
  onPost = () => undefined;
  vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
    const url = String(input);
    const method = init?.method ?? 'GET';
    const body = typeof init?.body === 'string' ? JSON.parse(init.body) : undefined;
    calls.push({ url, method, body });
    if (method === 'POST') {
      const reply = onPost(url, body);
      if (reply) return Response.json(reply.body, { status: reply.status ?? 200 });
    }
    if (url.endsWith('/listings')) return Response.json([]);
    if (url.startsWith('/api/provider/stays/inquiries')) return Response.json(inquiries);
    if (url === '/api/provider/commercial-services/manage') return Response.json(rooms, { status: roomsStatus });
    return Response.json({}, { status: 404 });
  });
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

async function openComposer() {
  render(<ProviderStays />);
  await screen.findByText('Trần Ngọc Mai');
  // A single Sent inquiry opens the form by itself, and its submit button shares the opener's name.
  const existing = screen.queryByRole('form', { name: 'Báo giá cho khách' });
  if (existing) return existing;
  const openBtn =
    screen.queryByRole('button', { name: 'Gửi báo giá' }) ??
    screen.queryByRole('button', { name: 'Cập nhật báo giá' });
  if (openBtn) fireEvent.click(openBtn);
  return screen.findByRole('form', { name: 'Báo giá cho khách' });
}
const fill = (form: HTMLElement, values: { room?: string; qty?: string; price?: string; note?: string }) => {
  const q = within(form);
  if (values.room !== undefined) fireEvent.change(q.getByLabelText(/Loại phòng/), { target: { value: values.room } });
  if (values.qty !== undefined) fireEvent.change(q.getByLabelText(/Số phòng/), { target: { value: values.qty } });
  if (values.price !== undefined) fireEvent.change(q.getByLabelText(/Tổng giá/), { target: { value: values.price } });
  if (values.note !== undefined) fireEvent.change(q.getByLabelText(/Ghi chú cho khách/), { target: { value: values.note } });
};

describe('TM-231 S5 offers on stay inquiries', () => {
  it('auto-opens the unified quote composer on a single Sent inquiry and offers quick actions on Replied', async () => {
    render(<ProviderStays />);
    expect(await screen.findByRole('form', { name: 'Báo giá cho khách' })).toBeDefined();
    expect(screen.getByRole('tab', { name: 'Báo giá phòng' })).toBeDefined();
    expect(screen.getByRole('tab', { name: 'Nhắn tư vấn' })).toBeDefined();
    expect(screen.getByRole('tab', { name: 'Từ chối' })).toBeDefined();
    cleanup();

    inquiries = [inquiry({ status: 'Replied', reply: 'ok' })];
    render(<ProviderStays />);
    expect(await screen.findByRole('button', { name: 'Gửi báo giá' })).toBeDefined();
    expect(screen.getByRole('button', { name: 'Từ chối' })).toBeDefined();
    expect(screen.queryByRole('button', { name: 'Nhắn tư vấn' })).toBeNull();
  });

  it('starts multiple inquiries collapsed with compact quick-action bars', async () => {
    inquiries = [inquiry({ id: 148 }), inquiry({ id: 149, contactName: 'Lê Minh' })];
    render(<ProviderStays />);
    await screen.findByText('Lê Minh');
    expect(screen.queryByRole('form', { name: 'Báo giá cho khách' })).toBeNull();
    expect(screen.getAllByRole('button', { name: 'Gửi báo giá' })).toHaveLength(2);
    expect(screen.getAllByRole('button', { name: 'Nhắn tư vấn' })).toHaveLength(2);
    expect(screen.getAllByRole('button', { name: 'Từ chối' })).toHaveLength(2);
  });

  it('preserves typed text when switching between quote, consult reply and decline tabs', async () => {
    const form = await openComposer();
    await waitFor(() => expect(within(form).getByRole('option', { name: /Deluxe/ })).toBeDefined());
    fill(form, { note: 'Ghi chú báo giá giữ lại' });

    fireEvent.click(screen.getByRole('tab', { name: 'Nhắn tư vấn' }));
    fireEvent.change(screen.getByLabelText(/Nội dung tư vấn cho khách/), {
      target: { value: 'Tư vấn giữ lại' },
    });

    fireEvent.click(screen.getByRole('tab', { name: 'Từ chối' }));
    fireEvent.click(screen.getByRole('button', { name: 'Hết phòng ngày khách chọn' }));
    expect((screen.getByLabelText(/Lý do từ chối/) as HTMLTextAreaElement).value).toBe('Hết phòng ngày khách chọn');

    fireEvent.click(screen.getByRole('tab', { name: 'Nhắn tư vấn' }));
    expect((screen.getByLabelText(/Nội dung tư vấn cho khách/) as HTMLTextAreaElement).value).toBe('Tư vấn giữ lại');

    fireEvent.click(screen.getByRole('tab', { name: 'Báo giá phòng' }));
    expect((screen.getByLabelText(/Ghi chú cho khách/) as HTMLTextAreaElement).value).toBe('Ghi chú báo giá giữ lại');
  });

  it('auto-selects a single room, shows online payment policy, and warns when payOS channel is not ready', async () => {
    rooms = [room({ paymentPolicy: 'Full', paymentChannelReady: false })];
    const form = await openComposer();
    const select = await within(form).findByLabelText<HTMLSelectElement>(/Loại phòng/);
    await waitFor(() => expect(select.value).toBe('5'));
    expect(within(form).getByText(/Thanh toán trước toàn bộ \(payOS\)/)).toBeDefined();
    expect(within(form).getByRole('alert').textContent).toMatch(/Kênh payOS chưa sẵn sàng/i);
    fill(form, { price: '1200000' });
    fireEvent.click(within(form).getByRole('button', { name: 'Gửi báo giá' }));
    expect(calls.some((call) => call.url.endsWith('/offers'))).toBe(false);
  });

  it('does not offer a quote or decline action on a declined or accepted-offer inquiry', async () => {
    inquiries = [inquiry({ status: 'Declined', reply: 'Hết phòng' })];
    render(<ProviderStays />);
    await screen.findByText('Trần Ngọc Mai');
    const declinedCard = within(screen.getByRole('article'));
    expect(declinedCard.queryByRole('button', { name: /báo giá/i })).toBeNull();
    expect(declinedCard.queryByRole('button', { name: /Từ chối/i })).toBeNull();
    cleanup();

    inquiries = [inquiry({ status: 'Replied', offer: offer({ status: 'Accepted', serviceBookingId: 77 }) })];
    render(<ProviderStays />);
    expect(await screen.findByText('Khách đã chấp nhận')).toBeDefined();
    const acceptedCard = within(screen.getByRole('article'));
    expect(acceptedCard.queryByRole('button', { name: /báo giá/i })).toBeNull();
    expect(acceptedCard.queryByRole('button', { name: /Từ chối/i })).toBeNull();
    expect(acceptedCard.getByRole('link', { name: 'Xem yêu cầu đặt phòng' }).getAttribute('href')).toBe('/provider/bookings/77');
  });

  it('warns and allows declining an inquiry that has an open offer', async () => {
    inquiries = [inquiry({ status: 'Replied', offer: offer() })];
    onPost = (url) =>
      url === '/api/provider/stays/inquiries/148/reply'
        ? { body: inquiry({ status: 'Declined', reply: 'Hết phòng ngày khách chọn', offer: offer({ status: 'Withdrawn' }) }) }
        : undefined;
    render(<ProviderStays />);
    fireEvent.click(await screen.findByRole('button', { name: 'Từ chối' }));
    expect(await screen.findByText(/tự động được rút khi bạn từ chối/i)).toBeDefined();
    fireEvent.click(screen.getByRole('button', { name: 'Hết phòng ngày khách chọn' }));
    fireEvent.click(screen.getByRole('button', { name: 'Từ chối yêu cầu' }));
    await waitFor(() =>
      expect(calls.find((call) => call.url === '/api/provider/stays/inquiries/148/reply')?.body)
        .toEqual({ reply: 'Hết phòng ngày khách chọn', declined: true }),
    );
    expect(await screen.findByText('Đã từ chối yêu cầu')).toBeDefined();
  });

  it('pre-fills existing open offer values when updating a quote', async () => {
    inquiries = [inquiry({ status: 'Replied', offer: offer({ serviceId: 5, quantity: 2, totalPrice: 2500000, note: 'Bao ăn sáng' }) })];
    render(<ProviderStays />);
    fireEvent.click(await screen.findByRole('button', { name: 'Cập nhật báo giá' }));
    const form = await screen.findByRole('form', { name: 'Báo giá cho khách' });
    await waitFor(() => expect((within(form).getByLabelText(/Loại phòng/) as HTMLSelectElement).value).toBe('5'));
    expect((within(form).getByLabelText(/Số phòng/) as HTMLInputElement).value).toBe('2');
    expect((within(form).getByLabelText(/Tổng giá/) as HTMLInputElement).value).toBe('2.500.000');
    expect((within(form).getByLabelText(/Ghi chú cho khách/) as HTMLTextAreaElement).value).toBe('Bao ăn sáng');
  });

  it('lists only open rooms of the same facility and shows the stay dates read-only with check-in/out times', async () => {
    inquiries = [inquiry({ facilityAddress: '188 Cửa Đại, Hội An, 560000, Việt Nam', facilityLatitude: 15.88, facilityLongitude: 108.35 })];
    rooms = [
      room({ fulfilmentLocationLabel: 'Quầy lễ tân khu A', pickupOrArrivalInstructions: 'Nhận phòng từ 14:00' }),
      room({ id: 6, name: 'Suite', availabilityStatus: 'Unavailable' }),
      room({ id: 7, name: 'Phòng cơ sở khác', poiId: 999 }),
    ];
    const form = await openComposer();
    expect(screen.getByText('188 Cửa Đại, Hội An, Việt Nam')).toBeDefined();
    const select = await within(form).findByLabelText<HTMLSelectElement>(/Loại phòng/);
    await waitFor(() => expect(within(select).getAllByRole('option').map((option) => option.textContent)).toEqual(expect.arrayContaining([expect.stringContaining('Deluxe')])));
    const labels = within(select).getAllByRole('option').map((option) => option.textContent ?? '');
    expect(labels.some((label) => label.includes('Suite'))).toBe(false);
    expect(labels.some((label) => label.includes('Phòng cơ sở khác'))).toBe(false);
    expect(within(form).getByText(/20\/12\/2026.*14:00/)).toBeDefined();
    expect(within(form).getByText(/22\/12\/2026.*12:00/)).toBeDefined();
    expect(within(form).getByText(/Quầy lễ tân khu A · 188 Cửa Đại, Hội An, Việt Nam/)).toBeDefined();
    expect(within(form).getByText(/Nhận phòng từ 14:00/)).toBeDefined();
  });

  it('says so when the hotel has no room open for sale and when rooms cannot be loaded', async () => {
    rooms = [room({ availabilityStatus: 'Unavailable' })];
    const form = await openComposer();
    expect(await within(form).findByText(/chưa có phòng đang mở bán/i)).toBeDefined();
    cleanup();
    roomsStatus = 500; rooms = {};
    const retryForm = await openComposer();
    expect(await within(retryForm).findByRole('button', { name: 'Thử lại' })).toBeDefined();
  });

  it.each([
    ['no room chosen', { room: '', qty: '1', price: '1000000' }, /chọn phòng/i],
    ['empty price', { room: '5', qty: '1', price: '' }, /nhập tổng giá/i],
    ['price zero', { room: '5', qty: '1', price: '0' }, /giá/i],
    ['negative price', { room: '5', qty: '1', price: '-500000' }, /âm/i],
    ['price with decimals', { room: '5', qty: '1', price: '1000000.5' }, /nguyên VND/i],
    ['price with mixed separators', { room: '5', qty: '1', price: '1.000,000' }, /không hợp lệ/i],
    ['price above the maximum', { room: '5', qty: '1', price: '10000000000' }, /tối đa/i],
    ['rooms above capacity', { room: '5', qty: '4', price: '1000000' }, /tối đa 3 phòng/i],
    ['rooms zero', { room: '5', qty: '0', price: '1000000' }, /số phòng/i],
  ])('blocks an offer with %s before sending', async (_name, values, message) => {
    const form = await openComposer();
    await waitFor(() => expect(within(form).getByRole('option', { name: /Deluxe/ })).toBeDefined());
    fill(form, values);
    fireEvent.click(within(form).getByRole('button', { name: 'Gửi báo giá' }));
    expect((await within(form).findByRole('alert')).textContent).toMatch(message);
    expect(calls.some((call) => call.url.endsWith('/offers'))).toBe(false);
  });

  it('caps the note at 1000 characters and sends a trimmed offer', async () => {
    onPost = (url) => (url.endsWith('/offers') ? { body: offer({ note: 'Bữa sáng' }) } : undefined);
    const form = await openComposer();
    await waitFor(() => expect(within(form).getByRole('option', { name: /Deluxe/ })).toBeDefined());
    expect((within(form).getByLabelText(/Ghi chú cho khách/) as HTMLTextAreaElement).maxLength).toBe(1000);
    fill(form, { room: '5', qty: '2', price: '2400000', note: '  Bữa sáng  ' });
    fireEvent.click(within(form).getByRole('button', { name: 'Gửi báo giá' }));
    await waitFor(() => expect(calls.find((call) => call.url === '/api/provider/stays/inquiries/148/offers')?.body)
      .toEqual({ serviceId: 5, quantity: 2, totalPrice: 2400000, note: 'Bữa sáng' }));
    expect(await screen.findByRole('heading', { name: 'Báo giá đã gửi' })).toBeDefined();
    expect(screen.getByText('Đang hiệu lực')).toBeDefined();
  });

  it('marks the inquiry as answered after an offer', async () => {
    onPost = (url) => (url.endsWith('/offers') ? { body: offer() } : undefined);
    const form = await openComposer();
    await waitFor(() => expect(within(form).getByRole('option', { name: /Deluxe/ })).toBeDefined());
    fill(form, { room: '5', qty: '1', price: '1200000' });
    fireEvent.click(within(form).getByRole('button', { name: 'Gửi báo giá' }));
    await screen.findByRole('heading', { name: 'Báo giá đã gửi' });
    expect(within(screen.getByRole('article')).getByText('Cơ sở đã phản hồi')).toBeDefined();
  });

  it.each([
    ['ServiceOffer.ServiceMismatch', 409, /phòng đang mở bán/i],
    ['ServiceBooking.ChannelNotReady', 409, /kênh thanh toán chưa sẵn sàng/i],
    ['ServiceBooking.AmountTooSmall', 422, /2\.000/],
    ['Stay.Conflict', 409, /đã bị từ chối hoặc ngày nhận phòng đã qua/i],
  ])('explains %s', async (errorCode, status, message) => {
    onPost = (url) => (url.endsWith('/offers') ? { status, body: { errorCode, title: 'x' } } : undefined);
    const form = await openComposer();
    await waitFor(() => expect(within(form).getByRole('option', { name: /Deluxe/ })).toBeDefined());
    fill(form, { room: '5', qty: '1', price: '1200000' });
    fireEvent.click(within(form).getByRole('button', { name: 'Gửi báo giá' }));
    expect((await within(form).findByRole('alert')).textContent).toMatch(message);
  });

  it('tells the hotel that a new offer replaces the open one', async () => {
    inquiries = [inquiry({ status: 'Replied', reply: 'ok', offer: offer() })];
    render(<ProviderStays />);
    fireEvent.click(await screen.findByRole('button', { name: 'Cập nhật báo giá' }));
    expect(await screen.findByText(/thay thế báo giá đang hiệu lực/i)).toBeDefined();
  });

  it('formats Vietnamese VND input (dots, commas, currency suffix) and lets the hotel apply the suggested room total', async () => {
    onPost = (url) => (url.endsWith('/offers') ? { body: offer({ totalPrice: 2400000 }) } : undefined);
    const form = await openComposer();
    await waitFor(() => expect(within(form).getByRole('option', { name: /Deluxe/ })).toBeDefined());

    fill(form, { room: '5', qty: '1' });
    expect(within(form).getByText(/Gợi ý theo đơn giá phòng/i).textContent).toContain('2.400.000');
    fireEvent.click(within(form).getByRole('button', { name: 'Áp dụng' }));
    const priceInput = within(form).getByLabelText(/Tổng giá/) as HTMLInputElement;
    expect(priceInput.value).toBe('2.400.000');

    // Manual formatted input with Vietnamese dot separators and trailing currency symbol
    fireEvent.change(priceInput, { target: { value: '3.650.500 ₫' } });
    expect(priceInput.value).toBe('3.650.500');

    fireEvent.click(within(form).getByRole('button', { name: 'Gửi báo giá' }));
    await waitFor(() =>
      expect(calls.find((call) => call.url === '/api/provider/stays/inquiries/148/offers')?.body)
        .toEqual({ serviceId: 5, quantity: 1, totalPrice: 3650500 })
    );
  });

  describe('offer card', () => {
    it('shows status, expiry, rooms, price and the amount due online, with a withdraw action while open', async () => {
      inquiries = [inquiry({ status: 'Replied', reply: 'ok', offer: offer() })];
      render(<ProviderStays />);
      const card = within((await screen.findByRole('heading', { name: 'Báo giá đã gửi' })).closest('section')!);
      expect(card.getByText('Đang hiệu lực')).toBeDefined();
      expect(card.getByText(/Deluxe/)).toBeDefined();
      expect(card.getByText(/Hết hạn lúc/)).toBeDefined();
      expect(card.getByText(/Thanh toán trực tuyến/)).toBeDefined();
      expect(card.getAllByText(/2\.400\.000/).length).toBeGreaterThan(0);
      expect(card.getByRole('button', { name: 'Rút báo giá' })).toBeDefined();
    });
    it('withdraws an open offer and then offers no further withdraw', async () => {
      inquiries = [inquiry({ status: 'Replied', reply: 'ok', offer: offer() })];
      onPost = (url) => (url === '/api/provider/stays/offers/9/withdraw' ? { body: offer({ status: 'Withdrawn' }) } : undefined);
      render(<ProviderStays />);
      fireEvent.click(await screen.findByRole('button', { name: 'Rút báo giá' }));
      expect(await screen.findByText('Đã rút')).toBeDefined();
      expect(screen.queryByRole('button', { name: 'Rút báo giá' })).toBeNull();
      expect(calls.some((call) => call.url === '/api/provider/stays/offers/9/withdraw' && call.method === 'POST')).toBe(true);
    });
    it('shows a withdraw failure without changing the card', async () => {
      inquiries = [inquiry({ status: 'Replied', reply: 'ok', offer: offer() })];
      onPost = () => ({ status: 409, body: { errorCode: 'ServiceOffer.NotOpen', title: 'x' } });
      render(<ProviderStays />);
      fireEvent.click(await screen.findByRole('button', { name: 'Rút báo giá' }));
      expect((await screen.findByRole('alert')).textContent).toMatch(/Báo giá không còn hiệu lực/);
      expect(screen.getByText('Đang hiệu lực')).toBeDefined();
    });
    it.each([['Expired', 'Đã hết hạn'], ['Withdrawn', 'Đã rút']] as const)('a %s offer has no withdraw action', async (status, label) => {
      inquiries = [inquiry({ status: 'Replied', reply: 'ok', offer: offer({ status }) })];
      render(<ProviderStays />);
      expect(await screen.findByText(label)).toBeDefined();
      expect(screen.queryByRole('button', { name: 'Rút báo giá' })).toBeNull();
    });
    it('links an accepted offer to its booking request', async () => {
      inquiries = [inquiry({ status: 'Replied', reply: 'ok', offer: offer({ status: 'Accepted', serviceBookingId: 77 }) })];
      render(<ProviderStays />);
      expect(await screen.findByText('Đã được chấp nhận')).toBeDefined();
      expect(screen.getByRole('link', { name: 'Xem yêu cầu đặt phòng' }).getAttribute('href')).toBe('/provider/bookings/77');
      expect(screen.queryByRole('button', { name: 'Rút báo giá' })).toBeNull();
    });
    it('says an offer without online payment is paid at the venue', async () => {
      inquiries = [inquiry({ status: 'Replied', reply: 'ok', offer: offer({ paymentPolicy: 'PayAtVenue', amountDueOnline: 0 }) })];
      render(<ProviderStays />);
      await screen.findByRole('heading', { name: 'Báo giá đã gửi' });
      expect(screen.getByText(/Thanh toán tại chỗ/)).toBeDefined();
      expect(screen.queryByText(/Thanh toán trực tuyến/)).toBeNull();
    });
  });
});
