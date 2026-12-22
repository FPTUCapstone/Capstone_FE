import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('./commercialServiceApi', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./commercialServiceApi')>()),
  commercialServiceRequest: vi.fn(),
}));
vi.mock('@/features/hotel-service-provider/services/workflowClient', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/features/hotel-service-provider/services/workflowClient')>()),
  workflowRequest: vi.fn(),
}));
import { commercialServiceRequest, formatVnd } from './commercialServiceApi';
import { workflowRequest } from '@/features/hotel-service-provider/services/workflowClient';
import { fromVietnamLocal, ServiceChanges, toVietnamLocal } from './ServiceChanges';

const change = (over = {}) => ({ id: 1, by: 'traveler', at: '2026-12-20T01:00:00Z', expiresAt: '2026-12-21T01:00:00Z', status: 'Pending',
  start: '2026-12-25T07:00:00Z', end: '2026-12-28T05:00:00Z', quantity: 2, serviceId: 2, serviceName: 'Phòng đôi', amount: 4800000,
  oldStart: '2026-12-25T07:00:00Z', oldEnd: '2026-12-27T05:00:00Z', oldQuantity: 2, oldServiceId: 2, oldAmount: 3200000,
  note: 'Ở thêm 1 đêm', refund: 0, due: 0, ...over });
const view = (over = {}) => ({ id: 7, version: 'v1', category: 'Hotel', startsAt: '2026-12-25T07:00:00Z', endsAt: '2026-12-27T05:00:00Z',
  quantity: 2, serviceId: 2, serviceName: 'Phòng đôi', totalPrice: 3200000, netPrepaid: 0, mode: 'any', changes: [], options: [], ...over });

beforeEach(() => vi.resetAllMocks());
afterEach(() => cleanup());

describe('Change requests', () => {
  it.each(['traveler', 'provider'] as const)('binds the selected price and requires a fresh proposal after a conflict for %s', async role => {
    const options = [
      { id: 2, name: 'Phòng đôi', priceAmount: 800000, priceUnit: 'PerNight' },
      { id: 3, name: 'Phòng lớn', priceAmount: 900000, priceUnit: 'PerNight', terms: { code: 'terms', securityPerUnit: 0 } },
    ];
    const api = role === 'provider' ? vi.mocked(workflowRequest) : vi.mocked(commercialServiceRequest);
    api.mockResolvedValueOnce(view({ options })).mockRejectedValueOnce({ status: 409 })
      .mockResolvedValueOnce(view({ options: [options[0], { ...options[1], priceAmount: 950000 }] }));
    render(<ServiceChanges role={role} id={7} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Đề xuất thay đổi' }));
    expect(screen.getByRole('option', { name: 'Phòng đôi · Đã đặt' })).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Loại phòng'), { target: { value: '3' } });
    fireEvent.click(screen.getByRole('button', { name: 'Gửi đề xuất' }));
    await waitFor(() => expect(api).toHaveBeenCalledTimes(3));
    expect(JSON.parse(String(api.mock.calls[1][1]?.body))).toMatchObject({
      serviceId: 3, expectedTerms: 'terms', expectedPriceAmount: 900000, expectedPriceUnit: 'PerNight',
    });
    expect(screen.queryByRole('button', { name: 'Gửi đề xuất' })).toBeNull();
    fireEvent.click(await screen.findByRole('button', { name: 'Đề xuất thay đổi' }));
    expect(screen.getByRole('option', { name: /Phòng lớn.*950\.000.*\/đêm/ })).toBeTruthy();
    expect(api).toHaveBeenCalledTimes(3);
  });

  it('lets a traveler propose only the guest count and keeps rooms unchanged', async () => {
    vi.mocked(commercialServiceRequest).mockResolvedValueOnce(view({ guests: 3 }))
      .mockResolvedValueOnce(view({ guests: 3, changes: [{ change: change({ oldGuests: 3, guests: 4 }), actions: ['withdraw'] }], mode: null }));
    render(<ServiceChanges role="traveler" id={7} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Đề xuất thay đổi' }));
    const guests = screen.getByLabelText('Số khách lưu trú') as HTMLInputElement;
    expect(guests.value).toBe('3');
    const send = screen.getByRole('button', { name: 'Gửi đề xuất' }) as HTMLButtonElement;
    for (const value of ['', '0', '1.5', '51']) {
      fireEvent.change(guests, { target: { value } });
      expect(send.disabled).toBe(true);
    }
    fireEvent.change(guests, { target: { value: '4' } });
    fireEvent.click(send);
    expect(await screen.findByText('Số khách')).toBeTruthy();
    expect(JSON.parse(String(vi.mocked(commercialServiceRequest).mock.calls[1][1]?.body))).toMatchObject({
      guests: 4, quantity: 2, serviceId: 2, amount: null,
    });
    expect(screen.getByText(/2 phòng · 3 khách/)).toBeTruthy();
  });

  it('shows the old and proposed guest counts when the provider confirms a change', async () => {
    vi.mocked(workflowRequest).mockResolvedValue(view({ guests: 2, mode: null,
      changes: [{ change: change({ oldGuests: 2, guests: 3 }), actions: ['accept', 'reject'] }] }));
    render(<ServiceChanges role="provider" id={7} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Đồng ý thay đổi' }));
    expect(screen.getByRole('dialog').textContent).toContain('Số khách2 → 3');
  });

  it.each([
    [false, 'Còn phải trả tại chỗ khi áp dụng'],
    [true, 'Phí gia hạn tại chỗ'],
  ] as const)('labels the accepted balance correctly for extension=%s', async (extension, label) => {
    const accepted = change({ status: 'Accepted', extension, due: 200000,
      oldAmount: 200000, amount: extension ? 400000 : 200000 });
    vi.mocked(commercialServiceRequest).mockResolvedValueOnce(view({
      category: 'Vehicle', changes: [{ change: accepted, actions: [] }], mode: null,
    }));
    render(<ServiceChanges role="traveler" id={7} />);
    expect(await screen.findByText(`${label}: ${formatVnd(200000)}.`, { normalizer: text => text })).toBeTruthy();
    expect(screen.queryByText(/Thanh toán thêm/)).toBeNull();
    expect(screen.getByText('Mục').tagName).toBe('DT');
  });

  it('converts Vietnam wall-clock values', () => {
    expect(toVietnamLocal('2026-12-25T07:00:00Z')).toBe('2026-12-25T14:00');
    expect(fromVietnamLocal('2026-12-28', '12:00')).toBe('2026-12-28T05:00:00.000Z');
  });

  it('lets the traveler propose an extension for a hotel stay with check-in and check-out dates', async () => {
    vi.mocked(commercialServiceRequest).mockResolvedValueOnce(view())
      .mockResolvedValueOnce(view({ changes: [{ change: change(), actions: ['withdraw'] }], mode: null }));
    render(<ServiceChanges role="traveler" id={7} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Đề xuất thay đổi' }));
    fireEvent.change(screen.getByLabelText('Ngày trả phòng'), { target: { value: '2026-12-28' } });
    fireEvent.change(screen.getByLabelText('Ghi chú cho bên còn lại'), { target: { value: 'Ở thêm 1 đêm' } });
    expect(screen.queryByLabelText(/Giá mới do đối tác báo/)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Gửi đề xuất' }));
    await waitFor(() => expect(commercialServiceRequest).toHaveBeenCalledTimes(2));
    const [path, init] = vi.mocked(commercialServiceRequest).mock.calls[1];
    expect(path).toBe('/traveler/service-ops/7/changes');
    expect(JSON.parse(String(init?.body))).not.toHaveProperty('expectedPriceAmount');
    expect(JSON.parse(String(init?.body))).not.toHaveProperty('expectedPriceUnit');
    expect(JSON.parse(String(init?.body))).toMatchObject({ version: 'v1', startsAt: '2026-12-25T07:00:00.000Z',
      endsAt: '2026-12-28T05:00:00.000Z', quantity: 2, amount: null, note: 'Ở thêm 1 đêm' });
    expect(await screen.findByText(/đơn hiện tại được giữ nguyên/)).toBeDefined();
    expect(screen.getByText(/Chờ trả lời/)).toBeDefined();
  });

  it('shows the provider old and new terms with the difference before accepting', async () => {
    vi.mocked(workflowRequest).mockResolvedValueOnce(view({ changes: [{ change: change(), actions: ['accept', 'reject'] }], mode: null }))
      .mockResolvedValueOnce(view({ changes: [{ change: change({ status: 'Accepted', due: 1600000 }), actions: [] }], mode: null, totalPrice: 4800000 }));
    const changed = vi.fn();
    render(<ServiceChanges role="provider" id={7} onChanged={changed} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Đồng ý thay đổi' }));
    const dialog = screen.getByRole('dialog', { name: 'Xác nhận trả lời đề xuất' });
    expect(dialog.textContent).toContain('+1.600.000');
    expect(dialog.textContent).toContain('thanh toán tại chỗ');
    fireEvent.click(screen.getByRole('button', { name: 'Xác nhận' }));
    await waitFor(() => expect(changed).toHaveBeenCalled());
    const [path, init] = vi.mocked(workflowRequest).mock.calls[1];
    expect(path).toBe('/api/provider/service-ops/7/changes/1');
    expect(JSON.parse(String(init?.body))).toEqual({ version: 'v1', decision: 'accept', reason: null });
    expect((await screen.findAllByText(/Đã áp dụng/)).length).toBeGreaterThan(0);
  });

  it('only allows changing the end once the service started', async () => {
    vi.mocked(workflowRequest).mockResolvedValue(view({ mode: 'extend' }));
    render(<ServiceChanges role="provider" id={7} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Đề xuất gia hạn' }));
    expect((screen.getByLabelText('Ngày nhận phòng') as HTMLInputElement).disabled).toBe(true);
    expect((screen.getByLabelText('Số phòng') as HTMLInputElement).disabled).toBe(true);
    expect((screen.getByLabelText('Ngày trả phòng') as HTMLInputElement).disabled).toBe(false);
  });

  it('renders nothing for a booking that cannot change and has no history', async () => {
    vi.mocked(commercialServiceRequest).mockResolvedValue(view({ mode: null }));
    const { container } = render(<ServiceChanges role="traveler" id={7} />);
    await waitFor(() => expect(commercialServiceRequest).toHaveBeenCalled());
    expect(container.querySelector('section')).toBeNull();
  });

  it('formats and validates a provider custom quote in VND before enabling proposal submission', async () => {
    vi.mocked(workflowRequest)
      .mockResolvedValueOnce(view())
      .mockResolvedValueOnce(view({ changes: [{ change: change({ amount: 4750500 }), actions: ['withdraw'] }], mode: null }));
    render(<ServiceChanges role="provider" id={7} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Đề xuất thay đổi' }));

    const amountInput = screen.getByLabelText(/Giá mới do đối tác báo/i) as HTMLInputElement;
    const sendButton = screen.getByRole('button', { name: 'Gửi đề xuất' }) as HTMLButtonElement;

    fireEvent.change(amountInput, { target: { value: '100000.5' } });
    expect(sendButton.disabled).toBe(true);
    expect(screen.getByRole('alert').textContent).toMatch(/số nguyên VND/i);

    fireEvent.change(amountInput, { target: { value: '4.750.500 ₫' } });
    expect(amountInput.value).toBe('4.750.500');
    expect(sendButton.disabled).toBe(false);

    fireEvent.click(sendButton);
    await waitFor(() => expect(workflowRequest).toHaveBeenCalledTimes(2));
    const [, init] = vi.mocked(workflowRequest).mock.calls[1];
    expect(JSON.parse(String(init?.body))).toMatchObject({ amount: 4750500 });
  });

  it('refreshes in place on refreshSignal, clears stale waiting notice, and confirms accepted change needs no extra step', async () => {
    const options = [
      { id: 2, name: 'Phòng Standard Giường Đôi', priceAmount: 650000, priceUnit: 'PerNight' },
      { id: 3, name: 'Phòng Deluxe Hướng Sông Hàn', priceAmount: 1100000, priceUnit: 'PerNight' },
    ];
    const pendingChange = change({
      serviceId: 3,
      serviceName: 'Phòng Deluxe Hướng Sông Hàn',
      oldServiceId: 2,
      oldAmount: 650000,
      amount: 3300000,
      status: 'Pending',
    });
    const acceptedChange = { ...pendingChange, status: 'Accepted', due: 3300000, decidedAt: '2026-12-22T09:53:00Z' };
    vi.mocked(commercialServiceRequest)
      .mockResolvedValueOnce(view({ options, serviceId: 2, serviceName: 'Phòng Standard Giường Đôi', totalPrice: 650000 }))
      .mockResolvedValueOnce(view({
        version: 'v2', options, serviceId: 2, serviceName: 'Phòng Standard Giường Đôi', totalPrice: 650000,
        mode: null, changes: [{ change: pendingChange, actions: ['withdraw'] }],
      }))
      .mockResolvedValueOnce(view({
        version: 'v3', options, serviceId: 3, serviceName: 'Phòng Deluxe Hướng Sông Hàn', totalPrice: 3300000,
        mode: 'any', changes: [{ change: acceptedChange, actions: [] }],
      }));

    const { rerender } = render(<ServiceChanges role="traveler" id={7} refreshSignal={0} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Đề xuất thay đổi' }));
    fireEvent.change(screen.getByLabelText('Loại phòng'), { target: { value: '3' } });
    fireEvent.click(screen.getByRole('button', { name: 'Gửi đề xuất' }));

    expect(await screen.findByText(/Đã gửi đề xuất/)).toBeDefined();
    expect(screen.getByRole('button', { name: 'Rút đề xuất' })).toBeDefined();
    expect(screen.getByText(/Phòng Standard Giường Đôi →/)).toBeDefined();

    rerender(<ServiceChanges role="traveler" id={7} refreshSignal={1} />);

    expect(await screen.findByText(/Không cần thao tác thêm cho đề xuất này/)).toBeDefined();
    expect(screen.queryByText(/Đã gửi đề xuất/)).toBeNull();
    expect(screen.queryByRole('button', { name: 'Rút đề xuất' })).toBeNull();
    expect(screen.getByText(`Còn phải trả tại chỗ khi áp dụng: ${formatVnd(3300000)}.`, { normalizer: text => text })).toBeDefined();
  });

  it('keeps an open proposal form intact when a background refresh sees a newer booking version', async () => {
    vi.mocked(commercialServiceRequest)
      .mockResolvedValueOnce(view({ version: 'v1' }))
      .mockResolvedValueOnce(view({ version: 'v2', totalPrice: 4000000 }));

    const { rerender } = render(<ServiceChanges role="traveler" id={7} refreshSignal={0} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Đề xuất thay đổi' }));
    fireEvent.change(screen.getByLabelText('Ghi chú cho bên còn lại'), { target: { value: 'Đang nhập dở' } });

    rerender(<ServiceChanges role="traveler" id={7} refreshSignal={1} />);

    expect(await screen.findByText(/Đơn vừa có cập nhật mới/)).toBeDefined();
    expect((screen.getByLabelText('Ghi chú cho bên còn lại') as HTMLTextAreaElement).value).toBe('Đang nhập dở');
  });

  it('calls onReload when the user clicks the manual refresh button', async () => {
    const onReload = vi.fn();
    vi.mocked(commercialServiceRequest).mockResolvedValue(view());
    render(<ServiceChanges role="traveler" id={7} onReload={onReload} />);
    fireEvent.click(await screen.findByRole('button', { name: /Tải lại/ }));
    expect(onReload).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(commercialServiceRequest).toHaveBeenCalledTimes(2));
  });
});
