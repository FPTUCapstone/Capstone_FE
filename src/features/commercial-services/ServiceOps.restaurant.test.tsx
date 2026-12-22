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

import { commercialServiceRequest } from './commercialServiceApi';
import { workflowRequest } from '@/features/hotel-service-provider/services/workflowClient';
import { ServiceOps, type UseState } from './ServiceOps';

const state = (over: Partial<UseState>): UseState => ({
  stage: 'Ready', vehicle: false, security: 0, balance: 1500000, deduction: 0, entries: [], restaurant: true, bill: 0, ...over,
});
const row = (s: UseState, actions: string[]) => ({ id: 42, name: 'Bàn 6 người', version: 'v1', state: s, actions });

beforeEach(() => vi.resetAllMocks());
afterEach(() => cleanup());

it('shows the agreed security balance and an itemised automatic fee on a stay', async () => {
  const stay = state({ restaurant: false, stage: 'Condition', security: 300000, deduction: 150000,
    lateFee: 100000, latePolicy: { perHour: 50000, graceMinutes: 15, cap: 150000 }, guests: 2, bill: 150000 });
  vi.mocked(commercialServiceRequest).mockResolvedValue([row(stay, ['agree', 'dispute'])]);
  render(<ServiceOps role="traveler" id={42} />);
  expect(await screen.findByText(/2 khách lưu trú/)).toBeDefined();
  expect(screen.getByText(/Phí trả trễ tự động/).textContent).toContain('100.000');
  expect(screen.getByText(/Hoàn bảo đảm/).textContent).toContain('150.000');
});

describe('Restaurant service record', () => {
  it('explains the table hold and offers only the provider steps the backend allows', async () => {
    vi.mocked(workflowRequest).mockResolvedValue([row(state({}), ['seat'])]);
    render(<ServiceOps role="provider" id={42} />);
    expect(await screen.findByText('Chờ khách đến nhận bàn')).toBeDefined();
    expect(screen.getByText(/Bàn được giữ 15 phút sau giờ hẹn/)).toBeDefined();
    expect(screen.getByRole('button', { name: 'Khách đã đến, nhận bàn' })).toBeDefined();
    expect(screen.queryByRole('button', { name: 'Ghi nhận khách không đến' })).toBeNull();
    expect(screen.queryByText(/Bảo đảm/)).toBeNull();
  });

  it('sends an itemised bill whose total is computed from the lines and needs a basis', async () => {
    const seated = { ...row(state({ stage: 'Seated' }), ['bill']), totalPrice: 1500000 };
    vi.mocked(workflowRequest).mockResolvedValueOnce([seated])
      .mockResolvedValueOnce([row(state({ stage: 'Bill', bill: 1850000, lines: [{ name: 'Lẩu hải sản', kind: 'item', quantity: 2, unitPrice: 925000 }] }), [])]);
    render(<ServiceOps role="provider" id={42} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Lập hóa đơn thực tế' }));
    fireEvent.change(screen.getByLabelText('Tên khoản 1'), { target: { value: 'Lẩu hải sản' } });
    fireEvent.change(screen.getByLabelText('Số lượng 1'), { target: { value: '2' } });
    fireEvent.change(screen.getByLabelText('Đơn giá 1'), { target: { value: '925000' } });
    expect(screen.getAllByText(/1\.850\.000/).length).toBeGreaterThan(0);
    const save = screen.getByRole('button', { name: 'Xác nhận ghi nhận' }) as HTMLButtonElement;
    fireEvent.change(screen.getByRole('textbox', { name: /Căn cứ hóa đơn/ }), { target: { value: 'Thêm món' } });
    expect(save.disabled).toBe(true);
    fireEvent.change(screen.getByRole('textbox', { name: /Căn cứ hóa đơn/ }), { target: { value: 'Gọi thêm 2 lẩu hải sản' } });
    expect(save.disabled).toBe(false);
    fireEvent.click(save);
    await waitFor(() => expect(workflowRequest).toHaveBeenCalledTimes(2));
    const [, init] = vi.mocked(workflowRequest).mock.calls[1];
    expect(JSON.parse(String(init?.body))).toEqual({ version: 'v1', action: 'bill', note: 'Gọi thêm 2 lẩu hải sản', amount: 1850000,
      lines: [{ name: 'Lẩu hải sản', kind: 'item', quantity: 2, unitPrice: 925000 }] });
    expect(await screen.findByText('Chờ khách xác nhận hóa đơn')).toBeDefined();
    expect(screen.getByRole('table')).toBeDefined();
  });

  it('shows the traveler the itemised bill with agree and dispute', async () => {
    vi.mocked(commercialServiceRequest).mockResolvedValue([{ ...row(state({ stage: 'Bill', bill: 1850000,
      lines: [{ name: 'Lẩu', kind: 'item', quantity: 2, unitPrice: 925000 }] }), ['agree', 'dispute']), amountPaid: 0 }]);
    render(<ServiceOps role="traveler" id={42} />);
    expect(await screen.findByText('Tổng hóa đơn')).toBeDefined();
    expect(screen.getByText(/được trừ một lần/)).toBeDefined();
    expect(screen.getByRole('button', { name: 'Đồng ý hóa đơn' })).toBeDefined();
    expect(screen.getByRole('button', { name: 'Báo sai lệch' })).toBeDefined();
  });

  it('keeps the bill unpaid until the provider confirms what it collected', async () => {
    const payment = state({ stage: 'Payment', bill: 1000000, due: 200000, reported: true });
    vi.mocked(commercialServiceRequest).mockResolvedValue([{ ...row(payment, ['dispute']), amountPaid: 800000 }]);
    render(<ServiceOps role="traveler" id={42} />);
    expect(await screen.findByText('Khách báo đã thanh toán, chờ đối tác xác nhận đã nhận')).toBeDefined();
    expect(screen.getByText('Còn phải thanh toán')).toBeDefined();
    expect(screen.getByText('Đã trả trước qua TripMate')).toBeDefined();
    expect(screen.queryByRole('button', { name: /đã thanh toán phần còn lại/ })).toBeNull();
    cleanup();
    vi.mocked(workflowRequest).mockResolvedValue([row(payment, ['collect', 'unpaid'])]);
    render(<ServiceOps role="provider" id={42} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Xác nhận đã nhận đủ tiền' }));
    expect(screen.getByText(/Số tiền:/).textContent).toContain('200.000');
    expect((screen.getByRole('button', { name: 'Xác nhận ghi nhận' }) as HTMLButtonElement).disabled).toBe(false);
  });

  it('names the open issue for Staff instead of a technical code', async () => {
    vi.mocked(workflowRequest).mockResolvedValue([row(state({ stage: 'Ready', issue: 'Seating' }), ['verify', 'retry'])]);
    render(<ServiceOps role="admin" />);
    expect(await screen.findByText(/Báo không được nhận bàn/)).toBeDefined();
    expect(screen.getByRole('button', { name: 'Lỗi nhà hàng: hủy và hoàn tiền' })).toBeDefined();
    expect(screen.getByRole('button', { name: 'Nhà hàng không có lỗi: tiếp tục' })).toBeDefined();
  });
});

describe('Not-served report for stays and rentals', () => {
  it('lets a hotel guest report no room and Staff conclude provider fault', async () => {
    vi.mocked(commercialServiceRequest).mockResolvedValue([row(state({ restaurant: false, stage: 'Ready', balance: 800000 }), ['unserved'])]);
    render(<ServiceOps role="traveler" id={42} />);
    expect(await screen.findByRole('button', { name: 'Báo không được nhận phòng' })).toBeDefined();
    cleanup();
    vi.mocked(workflowRequest).mockResolvedValue([row(state({ restaurant: false, vehicle: true, issue: 'Seating' }), ['verify', 'retry'])]);
    render(<ServiceOps role="admin" />);
    expect(await screen.findByText(/Báo chưa được phục vụ/)).toBeDefined();
    expect(screen.getByRole('button', { name: 'Lỗi đối tác: hủy và hoàn tiền' })).toBeDefined();
  });

  it('reloads authoritative state after a conflict or lost response on submit', async () => {
    vi.mocked(commercialServiceRequest)
      .mockResolvedValueOnce([row(state({ restaurant: false, vehicle: true, stage: 'Receipt' }), ['receive', 'dispute'])])
      .mockRejectedValueOnce(new TypeError('Failed to fetch'))
      .mockResolvedValueOnce([{
        ...row(state({ restaurant: false, vehicle: true, stage: 'Active' }), []),
        version: 'v2',
      }]);
    render(<ServiceOps role="traveler" id={42} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Đã nhận và thanh toán đúng' }));
    fireEvent.click(screen.getByRole('button', { name: 'Xác nhận ghi nhận' }));
    expect(await screen.findByText('Đang sử dụng')).toBeDefined();
    expect(screen.getByRole('alert').textContent).toContain('Chưa ghi nhận');
    expect(screen.queryByRole('button', { name: 'Đã nhận và thanh toán đúng' })).toBeNull();
    expect(commercialServiceRequest).toHaveBeenCalledTimes(3);
  });

  it('formats VND deduction input and blocks values exceeding the security limit', async () => {
    vi.mocked(workflowRequest)
      .mockResolvedValueOnce([row(state({ restaurant: false, vehicle: true, stage: 'Active', security: 500000 }), ['finish'])])
      .mockResolvedValueOnce([row(state({ restaurant: false, vehicle: true, stage: 'Condition', security: 500000, deduction: 150500 }), [])]);
    render(<ServiceOps role="provider" id={42} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Lập biên bản trả xe' }));

    fireEvent.change(screen.getByRole('textbox', { name: /Tình trạng khi trả/i }), {
      target: { value: 'Xước nhẹ chắn bùn trước khi bàn giao lại' },
    });
    const amountInput = screen.getByLabelText(/Khấu trừ tối đa/i) as HTMLInputElement;
    const saveButton = screen.getByRole('button', { name: 'Xác nhận ghi nhận' }) as HTMLButtonElement;

    fireEvent.change(amountInput, { target: { value: '600.000' } });
    expect(amountInput.value).toBe('600.000');
    expect(saveButton.disabled).toBe(true);
    expect(screen.getByRole('alert').textContent).toMatch(/tối đa là 500\.000 VND/i);

    fireEvent.change(amountInput, { target: { value: '150.500' } });
    expect(amountInput.value).toBe('150.500');
    expect(saveButton.disabled).toBe(false);
    fireEvent.click(saveButton);

    await waitFor(() => expect(workflowRequest).toHaveBeenCalledTimes(2));
    const [, init] = vi.mocked(workflowRequest).mock.calls[1];
    expect(JSON.parse(String(init?.body))).toMatchObject({ action: 'finish', amount: 150500 });
  });
});

describe('ServiceOps lifecycle stepper, next-step guidance, and sync', () => {
  it('shows hotel check-in progress stepper, exact early check-in guidance from startsAt, and refreshes parent via onReload', async () => {
    const onReload = vi.fn();
    const stayReady = {
      ...row(state({ restaurant: false, stage: 'Ready', balance: 3300000, security: 500000, guests: 2 }), []),
      startsAt: '2026-12-23T07:00:00Z',
      endsAt: '2026-12-26T05:00:00Z',
    };
    vi.mocked(workflowRequest).mockResolvedValue([stayReady]);

    render(<ServiceOps role="provider" id={42} onReload={onReload} />);

    const stepper = await screen.findByRole('list', { name: 'Tiến trình biên bản dịch vụ' });
    expect(stepper.textContent).toContain('Nhận phòng');
    expect(stepper.textContent).toContain('Trả tiền bảo đảm');
    expect(stepper.textContent).toContain('Hoàn tất');
    expect(screen.getByText(/00:00 ngày 23\/12\/2026/)).toBeDefined();

    fireEvent.click(screen.getByRole('button', { name: /Tải lại trạng thái/ }));
    expect(onReload).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(workflowRequest).toHaveBeenCalledTimes(2));
  });

  it('tells the traveler no extra action is needed before check-in and updates in place on refreshSignal', async () => {
    const stayReady = {
      ...row(state({ restaurant: false, stage: 'Ready', balance: 650000, security: 300000, guests: 2 }), []),
      version: 'v1',
      startsAt: '2026-12-23T07:00:00Z',
    };
    const stayUpdated = {
      ...row(state({ restaurant: false, stage: 'Ready', balance: 3300000, security: 500000, guests: 2 }), []),
      version: 'v2',
      name: 'Phòng Deluxe Hướng Sông Hàn',
      startsAt: '2026-12-23T07:00:00Z',
    };
    vi.mocked(commercialServiceRequest)
      .mockResolvedValueOnce([stayReady])
      .mockResolvedValueOnce([stayUpdated]);

    const { rerender } = render(<ServiceOps role="traveler" id={42} refreshSignal={0} />);
    expect(await screen.findByText(/chưa cần thao tác gì thêm lúc này/)).toBeDefined();

    rerender(<ServiceOps role="traveler" id={42} refreshSignal={1} />);
    expect(await screen.findByText(/Phòng Deluxe Hướng Sông Hàn/)).toBeDefined();
    expect(screen.getByText(/3\.800\.000/)).toBeDefined();
  });
});
