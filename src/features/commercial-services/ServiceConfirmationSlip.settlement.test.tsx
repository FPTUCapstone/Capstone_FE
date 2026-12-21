import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';
import { ServiceConfirmationSlip, slipAmounts } from './ServiceConfirmationSlip';
import type { UseState } from './ServiceOps';
import { formatVnd } from './commercialServiceApi';

afterEach(cleanup);

const item = {
  id: 1, requestCode: 'SR-1', serviceName: 'Phòng đôi', serviceCategory: 'Hotel', status: 'Confirmed',
  quantity: 2, startsAt: '2026-11-01T07:00:00Z', estimatedAmount: 800000, staySecurity: 600000, guests: 3,
};
const use: UseState = {
  stage: 'Refund', security: 600000, balance: 800000, vehicle: false, entries: [], deduction: 150000, lateFee: 100000,
};

it('uses the frozen total, ignoring legacy listing deposits and keeping security separate from room price', () => {
  expect(slipAmounts({ ...item, refundableDepositAmount: 123 })).toMatchObject({ deposit: 600000, dueOnSite: 800000 });
  expect(slipAmounts({ ...item, staySecurity: undefined, refundableDepositAmount: 123 }).deposit).toBe(0);
});

it('prints the deduction and distinguishes a reported repayment from a confirmed receipt', () => {
  const { rerender } = render(<ServiceConfirmationSlip item={item} useStateData={use} />);
  expect(screen.getByText('Tiền hoàn chờ khách xác nhận').parentElement?.textContent).toContain(formatVnd(450000));
  expect(screen.getByText('Khấu trừ từ bảo đảm').parentElement?.textContent).toContain(formatVnd(150000));
  expect(screen.getByText('Phí trả trễ trước điều chỉnh').parentElement?.textContent).toContain(formatVnd(100000));
  expect(screen.queryByText(/Cần chuẩn bị khi nhận/)).toBeNull();
  rerender(<ServiceConfirmationSlip item={{ ...item, status: 'Completed' }} useStateData={{
    ...use, stage: 'Closed', entries: [{ action: 'received', at: item.startsAt, role: 'traveler', note: '', amount: 0 }],
  }} />);
  expect(screen.getByText('Khách đã nhận tiền hoàn').parentElement?.textContent).toContain(formatVnd(450000));
});
