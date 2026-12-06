import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  createCoupon: vi.fn(),
  getEligibleCouponTours: vi.fn(),
}));

vi.mock('../services/couponApi', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../services/couponApi')>()),
  createCoupon: mocks.createCoupon,
  getEligibleCouponTours: mocks.getEligibleCouponTours,
}));

import { CreateCouponForm } from './CreateCouponForm';

describe('CreateCouponForm', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getEligibleCouponTours.mockResolvedValue([
      { id: 1, title: 'Da Nang highlights', destination: 'Da Nang', basePrice: 500000 },
    ]);
    mocks.createCoupon.mockResolvedValue({ couponId: 1, code: 'TRIP10' });
  });

  it('keeps selected tours when the operator creates another coupon and submits campaign name', async () => {
    render(<CreateCouponForm />);

    fireEvent.change(await screen.findByLabelText('Mã ưu đãi'), { target: { value: 'TRIP10' } });
    fireEvent.change(screen.getByLabelText('Tên chiến dịch'), { target: { value: '  Summer Festival 10%  ' } });
    fireEvent.change(screen.getByLabelText('Mức giảm (%)'), { target: { value: '10' } });
    fireEvent.change(screen.getByLabelText('Giảm tối đa (VNĐ)'), { target: { value: '100000' } });
    fireEvent.click(screen.getByRole('checkbox'));
    fireEvent.click(screen.getByRole('button', { name: 'Tạo và kích hoạt mã' }));

    fireEvent.click(await screen.findByRole('button', { name: 'Tạo mã khác' }));

    expect((screen.getByRole('checkbox') as HTMLInputElement).checked).toBe(true);
    expect((screen.getByLabelText('Tên chiến dịch') as HTMLInputElement).value).toBe('');
    await waitFor(() => expect(mocks.createCoupon).toHaveBeenCalledTimes(1));
    expect(mocks.createCoupon).toHaveBeenCalledWith(
      expect.objectContaining({ code: 'TRIP10', name: 'Summer Festival 10%' }),
    );
  });

  it('requires campaign name before submitting', async () => {
    render(<CreateCouponForm />);

    fireEvent.change(await screen.findByLabelText('Mã ưu đãi'), { target: { value: 'TRIP10' } });
    fireEvent.change(screen.getByLabelText('Mức giảm (%)'), { target: { value: '10' } });
    fireEvent.change(screen.getByLabelText('Giảm tối đa (VNĐ)'), { target: { value: '100000' } });
    fireEvent.click(screen.getByRole('checkbox'));
    fireEvent.click(screen.getByRole('button', { name: 'Tạo và kích hoạt mã' }));

    expect(await screen.findByText('Vui lòng nhập tên chiến dịch.')).toBeDefined();
    expect(mocks.createCoupon).not.toHaveBeenCalled();
  });

  it('distinguishes a failed tour load from an empty tour list and allows retry', async () => {
    mocks.getEligibleCouponTours
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValueOnce([
        { id: 1, title: 'Da Nang highlights', destination: 'Da Nang', basePrice: 500000 },
      ]);
    render(<CreateCouponForm />);

    fireEvent.click(await screen.findByRole('button', { name: 'Tải lại danh sách tour' }));

    expect(await screen.findByRole('checkbox')).toBeDefined();
    expect(mocks.getEligibleCouponTours).toHaveBeenCalledTimes(2);
  });

  it('uses the Stitch coupon-creation layout with accessible discount cards', async () => {
    render(<CreateCouponForm />);

    expect(await screen.findByRole('heading', { name: 'Tạo mã ưu đãi mới' })).toBeDefined();
    expect((screen.getByRole('radio', { name: 'Giảm theo phần trăm' }) as HTMLInputElement).checked).toBe(true);
    expect((screen.getByRole('radio', { name: 'Giảm số tiền cố định' }) as HTMLInputElement).checked).toBe(false);
    expect(screen.getByRole('button', { name: 'Tạo mã' })).toBeDefined();
  });
});
