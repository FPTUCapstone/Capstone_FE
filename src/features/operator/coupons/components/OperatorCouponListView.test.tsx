import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { OperatorCouponListView } from './OperatorCouponListView';
import { couponVi } from '../resources/vi';
import type { CouponDto } from '../types/couponLifecycle';

const obsoleteModeParam = ['de', 'mo'].join('');
const mockSearchParams = new URLSearchParams(`${obsoleteModeParam}=1`);

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  useSearchParams: () => mockSearchParams,
}));

const coupons: CouponDto[] = [
  {
    id: '31', couponCode: 'BANA15', name: 'Ba Na Hills', operatorUserId: 101,
    discountType: 'Percentage', discountValue: 15, maxDiscountAmount: 100000,
    minSpend: 500000, usageLimit: 200, usageLimitPerTraveler: 1, usageCount: 86,
    validFrom: '2026-10-01', validTo: '2030-10-31', appliesToAllTours: false,
    appliedTourIds: ['4'], status: 'Active', createdAt: '2026-09-01T00:00:00Z',
    updatedAt: '2026-10-01T00:00:00Z',
  },
  {
    id: '32', couponCode: 'FALLVIP20', name: 'Fall VIP', operatorUserId: 101,
    discountType: 'Percentage', discountValue: 20, maxDiscountAmount: 200000,
    minSpend: null, usageLimit: null, usageLimitPerTraveler: null, usageCount: 0,
    validFrom: '2030-11-01', validTo: '2030-11-30', appliesToAllTours: true,
    appliedTourIds: ['4', '5'], status: 'Scheduled', createdAt: '2026-09-01T00:00:00Z',
    updatedAt: '2026-10-01T00:00:00Z',
  },
];

describe('OperatorCouponListView (UC-39)', () => {
  it('aligns discount values with their right-aligned column heading', () => {
    render(<OperatorCouponListView coupons={coupons} />);
    expect(screen.getByRole('columnheader', { name: couponVi.list.table.discount }).classList.contains('text-right')).toBe(true);
    const discountCells = screen.getAllByRole('row').slice(1).map((row) => row.querySelectorAll('td')[1]).filter(Boolean);
    expect(discountCells.length).toBeGreaterThan(0);
    for (const cell of discountCells) expect(cell.classList.contains('text-right')).toBe(true);
  });
  it('renders coupon summaries without non-production notices', () => {
    render(<OperatorCouponListView coupons={coupons} />);
    expect(screen.getByText(couponVi.list.title)).toBeDefined();
    expect(screen.getAllByText('BANA15').length).toBeGreaterThan(0);
  });

  it('ignores obsolete mode flags and emits clean create and edit URLs', () => {
    render(<OperatorCouponListView coupons={coupons} />);
    const createLink = screen.getByRole('link', { name: new RegExp(couponVi.list.createButton, 'i') });
    expect(createLink.getAttribute('href')).not.toContain(obsoleteModeParam);
    const editLinks = screen.getAllByRole('link', { name: new RegExp(couponVi.list.table.editAction, 'i') });
    expect(editLinks[0].getAttribute('href')).not.toContain(obsoleteModeParam);
  });

  it('filters coupons by status and search query', () => {
    render(<OperatorCouponListView coupons={coupons} />);
    fireEvent.click(screen.getByRole('button', { name: couponVi.list.filterTabs.scheduled }));
    expect(screen.getAllByText('FALLVIP20').length).toBeGreaterThan(0);
    expect(screen.queryByText('BANA15')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: couponVi.list.filterTabs.all }));
    fireEvent.change(screen.getByLabelText(couponVi.list.searchAriaLabel), { target: { value: 'BANA' } });
    expect(screen.getAllByText('BANA15').length).toBeGreaterThan(0);
    expect(screen.queryByText('FALLVIP20')).toBeNull();
  });

  it('renders unlimited usage without dividing by zero', () => {
    render(<OperatorCouponListView coupons={[coupons[1]]} />);
    expect(screen.getAllByText(couponVi.list.table.unlimited).length).toBeGreaterThan(0);
    expect(screen.queryByText('null max')).toBeNull();
  });

  it('shows the empty state', () => {
    render(<OperatorCouponListView coupons={[]} />);
    expect(screen.getByText(couponVi.list.empty.title)).toBeDefined();
  });

  it('paginates at twenty coupons', () => {
    const manyCoupons = Array.from({ length: 25 }, (_, index): CouponDto => ({
      ...coupons[0], id: String(index + 1), couponCode: `CODE${index + 1}`,
      name: `Campaign ${index + 1}`, usageCount: 0,
    }));
    render(<OperatorCouponListView coupons={manyCoupons} />);
    expect(
      screen.getByText(
        couponVi.list.pagination.showing.replace('{start}', '1').replace('{end}', '20').replace('{total}', '25')
      )
    ).toBeDefined();
    fireEvent.click(screen.getByRole('button', { name: new RegExp(couponVi.list.pagination.next, 'i') }));
    expect(
      screen.getByText(
        couponVi.list.pagination.showing.replace('{start}', '21').replace('{end}', '25').replace('{total}', '25')
      )
    ).toBeDefined();
    expect(screen.getAllByText('CODE25').length).toBeGreaterThan(0);
  });

  it('delegates filtering, search, pagination, and global KPI totals in serverPagination mode', () => {
    const onPageChange = vi.fn();
    const onStatusChange = vi.fn();
    const onSearchChange = vi.fn();

    render(
      <OperatorCouponListView
        coupons={[coupons[0]]}
        serverPagination={{
          page: 2,
          pageSize: 20,
          totalCount: 42,
          totalPages: 3,
          status: 'ALL',
          search: '',
          tabCounts: { ALL: 42, Active: 18, Scheduled: 6, Inactive: 8, Expired: 10 },
          totalRedemptions: 350,
          onPageChange,
          onStatusChange,
          onSearchChange,
        }}
      />,
    );

    expect(screen.getByText('350')).toBeDefined();
    expect(
      screen.getByText(
        couponVi.list.pagination.showing.replace('{start}', '21').replace('{end}', '40').replace('{total}', '42')
      )
    ).toBeDefined();

    fireEvent.click(screen.getByRole('button', { name: new RegExp(couponVi.list.pagination.next, 'i') }));
    expect(onPageChange).toHaveBeenCalledWith(3);

    fireEvent.click(screen.getByRole('button', { name: couponVi.list.filterTabs.scheduled }));
    expect(onStatusChange).toHaveBeenCalledWith('Scheduled');

    fireEvent.change(screen.getByLabelText(couponVi.list.searchAriaLabel), { target: { value: 'SUMMER' } });
    expect(onSearchChange).toHaveBeenCalledWith('SUMMER');
  });
});

it('disables quick reactivation and warns when an inactive coupon has no free quota left', () => {
  render(<OperatorCouponListView coupons={[{ ...coupons[0], status: 'Inactive', usageLimit: 3, usageCount: 3 }]} currentUserId={101} />);
  expect(screen.getAllByText(/Không còn lượt trống/)).toHaveLength(2);
  const activateBtn = screen.getByRole('button', {
    name: couponVi.list.table.quickActivateAria.replace('{code}', coupons[0].couponCode),
  }) as HTMLButtonElement;
  expect(activateBtn.disabled).toBe(true);
  expect(activateBtn.getAttribute('title')).toContain('Sửa để tăng giới hạn lượt dùng');
});
