import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { OperatorTourListView } from './OperatorTourListView';
import type { TourPackageDto } from '../types/tourLifecycle';

const mockTours: TourPackageDto[] = [
  {
    id: 'tour-draft-1',
    tourCode: 'TP-001',
    operatorUserId: 101,
    title: 'Tour Bản Nháp Mẫu',
    destination: 'Đà Nẵng',
    category: 'Di sản & Thiên nhiên',
    durationDays: 1,
    basePrice: 500000,
    maxCapacity: 20,
    description: 'Mô tả',
    cancellationPolicy: 'Chính sách',
    status: 'Draft',
    version: 1,
    itinerary: [],
    schedules: [],
    media: [],
    createdAt: '2026-10-01',
    updatedAt: '2026-10-01',
  },
  {
    id: 'tour-approved-1',
    tourCode: 'TP-002',
    operatorUserId: 101,
    title: 'Tour Đã Xuất Bản',
    destination: 'Hội An',
    category: 'Văn hóa & Lịch sử',
    durationDays: 2,
    basePrice: 1200000,
    maxCapacity: 25,
    description: 'Mô tả',
    cancellationPolicy: 'Chính sách',
    status: 'Approved',
    version: 2,
    itinerary: [],
    schedules: [],
    media: [],
    createdAt: '2026-10-01',
    updatedAt: '2026-10-01',
  },
  {
    id: 'tour-pending-1',
    tourCode: 'TP-003',
    operatorUserId: 101,
    title: 'Tour Chờ Duyệt',
    destination: 'Huế',
    category: 'Di sản & Thiên nhiên',
    durationDays: 3,
    basePrice: 2000000,
    maxCapacity: 15,
    description: 'Mô tả',
    cancellationPolicy: 'Chính sách',
    status: 'Pending',
    version: 1,
    itinerary: [],
    schedules: [],
    media: [],
    createdAt: '2026-10-01',
    updatedAt: '2026-10-01',
  },
];

describe('OperatorTourListView', () => {
  it('right-aligns adult prices and their column heading', () => {
    render(<OperatorTourListView tours={mockTours} />);
    expect(screen.getByRole('columnheader', { name: 'Giá người lớn' }).classList.contains('text-right')).toBe(true);
    for (const row of screen.getAllByRole('row').slice(1)) {
      expect(row.querySelectorAll('td')[3].classList.contains('text-right')).toBe(true);
    }
  });
  describe('Demo Mode (?demo=1 continuity)', () => {
    it('preserves demo=1 on all action and navigation links when isDemo is true', () => {
      render(<OperatorTourListView tours={mockTours} isDemo={true} />);

      // Create Tour Link
      const createLink = screen.getByRole('link', { name: /Tạo gói tour mới/i });
      expect(createLink.getAttribute('href')).toBe('/partner/tours/new?demo=1');

      // Edit Draft Link
      const editButtons = screen.getAllByRole('link', { name: /Chỉnh sửa/i });
      expect(editButtons[0].getAttribute('href')).toBe('/partner/tours/tour-draft-1/edit?demo=1');
      expect(editButtons[1].getAttribute('href')).toBe('/partner/tours/tour-approved-1/edit?demo=1');

      // View Pending Link
      const viewPendingLink = screen.getByRole('link', { name: /Xem chi tiết/i });
      expect(viewPendingLink.getAttribute('href')).toBe('/partner/tours/tour-pending-1/edit?demo=1');

      // Submit Draft Link
      const submitLink = screen.getByRole('link', { name: /Gửi duyệt/i });
      expect(submitLink.getAttribute('href')).toBe('/partner/tours/tour-draft-1/submit?demo=1');

      // Title link
      const titleLink = screen.getByRole('link', { name: /Tour Bản Nháp Mẫu/i });
      expect(titleLink.getAttribute('href')).toBe('/partner/tours/tour-draft-1/edit?demo=1');
    });

    it('keeps production URLs clean without demo parameter when isDemo is false', () => {
      render(<OperatorTourListView tours={mockTours} isDemo={false} />);

      const createLink = screen.getByRole('link', { name: /Tạo gói tour mới/i });
      expect(createLink.getAttribute('href')).toBe('/partner/tours/new');

      const editButtons = screen.getAllByRole('link', { name: /Chỉnh sửa/i });
      expect(editButtons[0].getAttribute('href')).toBe('/partner/tours/tour-draft-1/edit');
      expect(editButtons[1].getAttribute('href')).toBe('/partner/tours/tour-approved-1/edit');

      const viewPendingLink = screen.getByRole('link', { name: /Xem chi tiết/i });
      expect(viewPendingLink.getAttribute('href')).toBe('/partner/tours/tour-pending-1/edit');

      const submitLink = screen.getByRole('link', { name: /Gửi duyệt/i });
      expect(submitLink.getAttribute('href')).toBe('/partner/tours/tour-draft-1/submit');

      const titleLink = screen.getByRole('link', { name: /Tour Bản Nháp Mẫu/i });
      expect(titleLink.getAttribute('href')).toBe('/partner/tours/tour-draft-1/edit');
    });
  });

  it('aligns Published and Approved tab counts and rows with live badge state (DH-01)', () => {
    const toursWithLiveApproved: TourPackageDto[] = [
      ...mockTours,
      {
        ...mockTours[1],
        id: 'tour-approved-live',
        tourCode: 'TP-004',
        title: 'Tour Đã Duyệt Và Xuất Bản',
        status: 'Approved',
        publishedAtUtc: '2020-01-01T00:00:00Z',
      },
      {
        ...mockTours[1],
        id: 'tour-published-1',
        tourCode: 'TP-005',
        title: 'Tour Status Published',
        status: 'Published',
      },
    ];
    render(<OperatorTourListView tours={toursWithLiveApproved} />);

    const publishedTab = screen.getByRole('button', { name: /Đã công khai/i });
    const approvedTab = screen.getByRole('button', { name: /Đã duyệt/i });
    expect(publishedTab.textContent).toContain('2');
    expect(approvedTab.textContent).toContain('1');

    fireEvent.click(publishedTab);
    expect(screen.getByText('Tour Đã Duyệt Và Xuất Bản')).toBeTruthy();
    expect(screen.getByText('Tour Status Published')).toBeTruthy();
    expect(screen.queryByText('Tour Đã Xuất Bản')).toBeNull();

    fireEvent.click(approvedTab);
    expect(screen.getByText('Tour Đã Xuất Bản')).toBeTruthy();
    expect(screen.queryByText('Tour Đã Duyệt Và Xuất Bản')).toBeNull();
  });

  it('links each tour row to its filtered registrants list with and without demo mode', () => {
    const { rerender } = render(<OperatorTourListView tours={mockTours} isDemo={false} />);
    const registrantLinks = screen.getAllByRole('link', { name: /Khách đăng ký/i });
    expect(registrantLinks.length).toBeGreaterThan(0);
    expect(registrantLinks[0].getAttribute('href')).toBe('/partner/bookings?tourId=tour-approved-1');

    rerender(<OperatorTourListView tours={mockTours} isDemo={true} />);
    expect(screen.getAllByRole('link', { name: /Khách đăng ký/i })[0].getAttribute('href')).toBe(
      '/partner/bookings?tourId=tour-approved-1&demo=1',
    );
  });

  it('delegates tab, search, and page controls in serverPagination mode', () => {
    const onPageChange = vi.fn();
    const onFilterChange = vi.fn();
    const onSearchChange = vi.fn();

    render(
      <OperatorTourListView
        tours={[mockTours[0]]}
        serverPagination={{
          page: 1,
          pageSize: 20,
          totalCount: 45,
          totalPages: 3,
          filter: 'ALL',
          search: '',
          statusCounts: {
            ALL: 45, Draft: 10, Pending: 5, Approved: 5, Published: 20, Inactive: 3, Rejected: 2,
          },
          onPageChange,
          onFilterChange,
          onSearchChange,
        }}
      />,
    );

    expect(screen.getByText('Hiển thị 1–20 / 45 gói tour')).toBeTruthy();
    expect(screen.getByText('Trang 1 / 3')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Trang sau' }));
    expect(onPageChange).toHaveBeenCalledWith(2);

    fireEvent.click(screen.getByRole('button', { name: /Đã công khai/i }));
    expect(onFilterChange).toHaveBeenCalledWith('Published');

    fireEvent.click(screen.getByRole('button', { name: /Chưa có đợt mới/i }));
    expect(onFilterChange).toHaveBeenCalledWith('no-upcoming');

    fireEvent.change(screen.getByLabelText('Tìm kiếm gói tour'), { target: { value: 'Hội An' } });
    expect(onSearchChange).toHaveBeenCalledWith('Hội An');
  });
});

it('filters public tours with explicitly zero upcoming departures and avoids claiming positive count means open sales', () => {
  const tours: TourPackageDto[] = [
    { ...mockTours[1], status: 'Published', upcomingDepartureCount: 0 },
    { ...mockTours[0], status: 'Published', upcomingDepartureCount: 2 },
    { ...mockTours[2], status: 'Published' },
  ];
  render(<OperatorTourListView tours={tours} initialFilter="no-upcoming" />);
  expect(screen.getByText('Chưa có đợt khởi hành mới')).toBeTruthy();
  expect(screen.getByRole('link', { name: 'Thêm đợt' }).getAttribute('href')).toBe('/partner/tours/tour-approved-1/edit?action=add-departure');
  expect(screen.queryByText(tours[1].title)).toBeNull();
  expect(screen.queryByText(tours[2].title)).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: /Tất cả/ }));
  expect(screen.getByText('2 đợt khởi hành sắp tới')).toBeTruthy();
  expect(screen.getByText('Chưa có thông tin lịch khởi hành')).toBeTruthy();
});

it('links Approved and Published tour titles to read-only detail page and shows rejection reason for Rejected tours', () => {
  const tours: TourPackageDto[] = [
    { ...mockTours[1], id: 'tour-pub-1', status: 'Published', title: 'Tour Công Khai' },
    { ...mockTours[0], id: 'tour-rej-1', status: 'Rejected', title: 'Tour Bị Từ Chối', rejectionReason: 'Thiếu thông tin điểm đón' },
  ];
  render(<OperatorTourListView tours={tours} isDemo={false} />);
  expect(screen.getByRole('link', { name: 'Tour Công Khai' }).getAttribute('href')).toBe('/partner/tours/tour-pub-1');
  expect(screen.getByText('Lý do: Thiếu thông tin điểm đón')).toBeTruthy();
});
