import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/features/hotel-service-provider/services/staffRefundService', () => ({ StaffRefundService: { list: vi.fn() } }));
import { StaffRefundService, type PendingServiceRefund } from '@/features/hotel-service-provider/services/staffRefundService';
import { WorkflowError } from '@/features/hotel-service-provider/services/workflowClient';
import { ServiceRefundsScreen } from './ServiceRefundsScreen';

const row = (over: Partial<PendingServiceRefund> = {}): PendingServiceRefund => ({
  bookingId: 11, requestCode: 'SR-11', serviceId: 5, serviceName: 'Deluxe Riverside', providerName: 'Khách sạn Sông Hàn', status: 'Cancelled',
  cancelledBy: 'Provider', amountPaid: 1200000, refundAmount: 1200000, pendingSinceUtc: '2026-12-01T03:00:00Z', daysPending: 9, ...over,
});
const page = (items: PendingServiceRefund[], totalCount = items.length, pageNumber = 1) => ({ items, totalCount, page: pageNumber, pageSize: 20 });

beforeEach(() => { vi.resetAllMocks(); vi.mocked(StaffRefundService.list).mockResolvedValue(page([row()])); });

describe('Staff pending service refunds (TM-231 S6)', () => {
  it('lists each pending refund with who owes it and how long it has waited, read-only', async () => {
    render(<ServiceRefundsScreen />);
    const table = await screen.findByRole('table', { name: 'Hoàn tiền dịch vụ chờ xử lý' });
    const cells = within(table);
    expect(cells.getByText('SR-11')).toBeDefined();
    expect(cells.getByText('Deluxe Riverside')).toBeDefined();
    expect(cells.getByText('Khách sạn Sông Hàn')).toBeDefined();
    expect(cells.getByText('Đối tác')).toBeDefined();
    expect(cells.getAllByText(/1\.200\.000/).length).toBe(2);
    expect(cells.getByText(/9 ngày/)).toBeDefined();
    expect(screen.queryByRole('button', { name: /xác nhận|hoàn tiền xong|duyệt/i })).toBeNull();
    expect(screen.queryByText(/0905|@/)).toBeNull();
    expect(StaffRefundService.list).toHaveBeenCalledWith({ olderThanDays: undefined, page: 1, pageSize: 20 });
  });

  it.each([['3 ngày trở lên', 3], ['7 ngày trở lên', 7]])('filters refunds waiting %s', async (label, days) => {
    render(<ServiceRefundsScreen />);
    await screen.findByRole('table');
    fireEvent.change(screen.getByLabelText('Chờ từ'), { target: { value: String(days) } });
    await waitFor(() => expect(StaffRefundService.list).toHaveBeenLastCalledWith({ olderThanDays: days, page: 1, pageSize: 20 }));
    expect(screen.getByRole('option', { name: label })).toBeDefined();
    fireEvent.change(screen.getByLabelText('Chờ từ'), { target: { value: '' } });
    await waitFor(() => expect(StaffRefundService.list).toHaveBeenLastCalledWith({ olderThanDays: undefined, page: 1, pageSize: 20 }));
  });

  it('pages through the list and returns to page 1 when the filter changes', async () => {
    vi.mocked(StaffRefundService.list).mockResolvedValue(page([row()], 41));
    render(<ServiceRefundsScreen />);
    await screen.findByRole('table');
    expect(screen.getByText(/Trang 1 \/ 3/)).toBeDefined();
    fireEvent.click(screen.getByRole('button', { name: 'Trang sau' }));
    await waitFor(() => expect(StaffRefundService.list).toHaveBeenLastCalledWith({ olderThanDays: undefined, page: 2, pageSize: 20 }));
    fireEvent.change(screen.getByLabelText('Chờ từ'), { target: { value: '7' } });
    await waitFor(() => expect(StaffRefundService.list).toHaveBeenLastCalledWith({ olderThanDays: 7, page: 1, pageSize: 20 }));
  });

  it('shows an empty state instead of an empty table', async () => {
    vi.mocked(StaffRefundService.list).mockResolvedValue(page([]));
    render(<ServiceRefundsScreen />);
    expect(await screen.findByText('Không có khoản hoàn tiền dịch vụ nào đang chờ xử lý.')).toBeDefined();
    expect(screen.queryByRole('table')).toBeNull();
  });

  it('shows the failure with a retry and no fake rows', async () => {
    vi.mocked(StaffRefundService.list).mockRejectedValueOnce(new WorkflowError()).mockResolvedValueOnce(page([row()]));
    render(<ServiceRefundsScreen />);
    expect((await screen.findByRole('alert')).textContent).toMatch(/Chưa thể|không thể/i);
    expect(screen.queryByRole('table')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Thử lại' }));
    expect(await screen.findByRole('table')).toBeDefined();
  });

  it('labels a refund with no known canceller as unknown', async () => {
    vi.mocked(StaffRefundService.list).mockResolvedValue(page([row({ cancelledBy: undefined, status: 'Confirmed' })]));
    render(<ServiceRefundsScreen />);
    const table = await screen.findByRole('table');
    expect(within(table).getByText('—')).toBeDefined();
  });
});

describe('Staff pending service refunds on a narrow screen (TM-231 acceptance F4)', () => {
  it('labels every cell so each row can stack as a card instead of hiding the money columns', async () => {
    render(<ServiceRefundsScreen />);
    const table = await screen.findByRole('table', { name: 'Hoàn tiền dịch vụ chờ xử lý' });
    const cells = within(table).getAllByRole('cell');
    expect(cells.map((cell) => cell.getAttribute('data-label'))).toEqual(
      ['Mã yêu cầu', 'Dịch vụ', 'Nhà cung cấp', 'Trạng thái', 'Hủy bởi', 'Đã thanh toán', 'Cần hoàn', 'Chờ từ'],
    );
  });
});
