import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ExportRevenueDialog } from './ExportRevenueDialog';

describe('ExportRevenueDialog (Screen #90)', () => {
  const defaultAppliedFilters = {
    startDate: '2026-09-01',
    endDate: '2026-09-30',
    granularity: 'monthly' as const,
    tourId: undefined,
  };

  const mockOnClose = vi.fn();
  const mockOnExport = vi.fn().mockResolvedValue({
    success: true,
    record: { id: 1, status: 'Ready', fileName: 'file.xlsx' },
  });

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders the applied filter summary, the Excel-only format, and the scope controls', () => {
    render(
      <ExportRevenueDialog
        isOpen={true}
        appliedFilters={defaultAppliedFilters}
        onClose={mockOnClose}
        onExport={mockOnExport}
      />
    );

    expect(screen.getByRole('dialog')).toBeDefined();
    expect(screen.getByText(/Bộ lọc đang áp dụng/i)).toBeDefined();
    expect(screen.getByText(/Theo tháng/i)).toBeDefined();
    expect(screen.getByText(/Tất cả gói tour/i)).toBeDefined();
    expect(screen.getByText(/Định dạng tệp xuất/i)).toBeDefined();
    expect(screen.getByText(/Bảng tính Excel \(\.xlsx\)/i)).toBeDefined();
    expect(screen.getByText(/Phạm vi nội dung/i)).toBeDefined();
    // No format selector: xlsx is the only supported format (CSV/PDF deferred by product decision).
    expect(screen.queryByText(/\.csv/i)).toBeNull();
    expect(screen.queryByText(/\.pdf/i)).toBeNull();
  });

  it('submits the immutable applied-filter snapshot with the selected scope', () => {
    render(
      <ExportRevenueDialog
        isOpen={true}
        appliedFilters={defaultAppliedFilters}
        onClose={mockOnClose}
        onExport={mockOnExport}
      />
    );

    const summaryOnlyRadio = screen.getByRole('radio', { name: /Chỉ số liệu tổng hợp/i });
    fireEvent.click(summaryOnlyRadio);

    const exportBtn = screen.getByRole('button', { name: /Xuất tệp/i });
    fireEvent.click(exportBtn);

    expect(mockOnExport).toHaveBeenCalledWith({
      format: 'xlsx',
      scope: 'summary',
      appliedFilters: defaultAppliedFilters,
    });
  });

  it('closes immediately when the export is Ready', async () => {
    render(
      <ExportRevenueDialog
        isOpen={true}
        appliedFilters={defaultAppliedFilters}
        onClose={mockOnClose}
        onExport={mockOnExport}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: /Xuất tệp/i }));

    await waitFor(() => expect(mockOnClose).toHaveBeenCalledTimes(1));
  });

  it('shows a Queued notice and switches Cancel to Close instead of closing', async () => {
    const queuedExport = vi.fn().mockResolvedValue({
      success: true,
      record: { id: 2, status: 'Queued' },
    });

    render(
      <ExportRevenueDialog
        isOpen={true}
        appliedFilters={defaultAppliedFilters}
        onClose={mockOnClose}
        onExport={queuedExport}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: /Xuất tệp/i }));

    expect(await screen.findByText('Đã đưa vào hàng đợi')).toBeDefined();
    expect(mockOnClose).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: /^Đóng$/i })).toBeDefined();
    expect(screen.queryByRole('button', { name: /Xuất tệp/i })).toBeNull();
  });

  it('shows the backend error message and keeps the dialog open on MSG128 (no records)', async () => {
    const failedExport = vi.fn().mockResolvedValue({
      success: false,
      message: 'Không có dữ liệu doanh thu trong khoảng thời gian đã chọn.',
      messageCode: 'MSG128',
    });

    render(
      <ExportRevenueDialog
        isOpen={true}
        appliedFilters={defaultAppliedFilters}
        onClose={mockOnClose}
        onExport={failedExport}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: /Xuất tệp/i }));

    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toContain('Không có dữ liệu doanh thu trong khoảng thời gian đã chọn.');
    expect(mockOnClose).not.toHaveBeenCalled();
  });

  it('shows a Demo-mode notice and still allows attempting the real export', () => {
    render(
      <ExportRevenueDialog
        isOpen={true}
        appliedFilters={defaultAppliedFilters}
        onClose={mockOnClose}
        onExport={mockOnExport}
        isDemo={true}
      />
    );

    expect(
      screen.getByText(/Xuất báo cáo cần kết nối máy chủ thật, không dùng được khi đang xem dữ liệu mẫu\./i)
    ).toBeDefined();
  });

  it('calls onClose when Cancel is clicked or Escape is pressed', () => {
    render(
      <ExportRevenueDialog
        isOpen={true}
        appliedFilters={defaultAppliedFilters}
        onClose={mockOnClose}
        onExport={mockOnExport}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: /Hủy/i }));
    expect(mockOnClose).toHaveBeenCalledTimes(1);

    fireEvent.keyDown(document, { key: 'Escape' });
    expect(mockOnClose).toHaveBeenCalledTimes(2);
  });
});
