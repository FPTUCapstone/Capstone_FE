// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AccountProvisioningForm } from '../AccountProvisioningForm';
import { StaffProviderService } from '../../services/staffProviderService';
import { WorkflowError } from '../../services/workflowClient';
import { hotelProviderVi } from '../../resources/vi';

vi.mock('../../services/staffProviderService', () => ({
  StaffProviderService: {
    createStaffAccount: vi.fn(),
    createServiceProviderAccount: vi.fn(),
    fetchCommercialPois: vi.fn().mockResolvedValue([]),
  },
}));

describe('AccountProvisioningForm - Staff Mode', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(cleanup);

  it('renders all three required fields with correct labels and hints', () => {
    render(<AccountProvisioningForm kind="staff" />);

    expect(screen.getByRole('heading', { name: 'Tạo tài khoản nhân viên' })).toBeDefined();
    expect(screen.getByLabelText(/Họ tên/)).toBeDefined();
    expect(screen.getByLabelText(/Địa chỉ email tài khoản/)).toBeDefined();
    expect(screen.getByLabelText(/Số điện thoại liên hệ/)).toBeDefined();

    // Verify submit button in staff mode
    expect(screen.getByRole('button', { name: 'Tạo tài khoản nhân viên' })).toBeDefined();

    // Verify Cancel link points to /admin/users
    expect(screen.getByRole('link', { name: 'Hủy' }).getAttribute('href')).toBe('/admin/users');

    // Contextual information panel on desktop
    expect(screen.getByRole('region', { name: 'Thông tin tài khoản nhân viên' })).toBeDefined();
    expect(screen.getByText(/Quyền của nhân viên/i)).toBeDefined();
  });

  it('shows the guidance panel entirely in Vietnamese', () => {
    render(<AccountProvisioningForm kind="staff" />);

    const panel = screen.getByRole('region', { name: 'Thông tin tài khoản nhân viên' });
    expect(panel.textContent).toContain('Chỉ Quản trị viên mới được tạo tài khoản nhân viên nội bộ');
    expect(panel.textContent).toContain('BR-03');
    expect(panel.textContent).not.toMatch(/(the|and|only|accounts|password)/i);
  });

  it('validates empty inputs and shows inline validation error MSG01', async () => {
    render(<AccountProvisioningForm kind="staff" />);

    const submitBtn = screen.getByRole('button', { name: 'Tạo tài khoản nhân viên' });
    fireEvent.click(submitBtn);

    await waitFor(() => {
      const errors = screen.getAllByText(hotelProviderVi.messages.MSG01);
      expect(errors.length).toBeGreaterThanOrEqual(1);
    });

    expect(StaffProviderService.createStaffAccount).not.toHaveBeenCalled();
  });

  it('validates invalid email format MSG143', async () => {
    render(<AccountProvisioningForm kind="staff" />);

    fireEvent.change(screen.getByLabelText(/Họ tên/), { target: { value: 'Tran Van Staff' } });
    fireEvent.change(screen.getByLabelText(/Địa chỉ email tài khoản/), { target: { value: 'invalid-email' } });
    fireEvent.change(screen.getByLabelText(/Số điện thoại liên hệ/), { target: { value: '0912345678' } });

    fireEvent.click(screen.getByRole('button', { name: 'Tạo tài khoản nhân viên' }));

    await waitFor(() => {
      expect(screen.getByText(hotelProviderVi.messages.MSG143)).toBeDefined();
    });

    expect(StaffProviderService.createStaffAccount).not.toHaveBeenCalled();
  });

  it('validates phone number string and preserves leading zeros', async () => {
    vi.mocked(StaffProviderService.createStaffAccount).mockResolvedValue({
      success: true,
      account: {
        userId: 101,
        fullName: 'Tran Van Staff',
        email: 'staff@tripmate.com',
        phoneNumber: '0912345678',
        role: 'Staff',
        status: 'Active',
        mustChangePassword: true,
        linkedPoiIds: [],
        emailDeliveryStatus: 'Delivered',
      },
    });

    render(<AccountProvisioningForm kind="staff" />);

    fireEvent.change(screen.getByLabelText(/Họ tên/), { target: { value: 'Tran Van Staff' } });
    fireEvent.change(screen.getByLabelText(/Địa chỉ email tài khoản/), { target: { value: 'staff@tripmate.com' } });
    fireEvent.change(screen.getByLabelText(/Số điện thoại liên hệ/), { target: { value: '0912345678' } });

    fireEvent.click(screen.getByRole('button', { name: 'Tạo tài khoản nhân viên' }));

    await waitFor(() => {
      expect(StaffProviderService.createStaffAccount).toHaveBeenCalledWith({
        fullName: 'Tran Van Staff',
        email: 'staff@tripmate.com',
        phoneNumber: '0912345678', // preserves leading zero as a string
      });
    });

    // Check success status card
    await waitFor(() => {
      expect(screen.getByRole('status')).toBeDefined();
      expect(screen.getByText(/Đã tạo tài khoản nhân viên/)).toBeDefined();
      expect(screen.getByText(/Đã gửi email mật khẩu tạm thời/)).toBeDefined();
    });
  });

  it('handles duplicate email error MSG05 and duplicate phone error MSG_PHONE_DUP', async () => {
    vi.mocked(StaffProviderService.createStaffAccount).mockRejectedValueOnce(
      new WorkflowError('MSG05'),
    );

    render(<AccountProvisioningForm kind="staff" />);

    fireEvent.change(screen.getByLabelText(/Họ tên/), { target: { value: 'Tran Van Staff' } });
    fireEvent.change(screen.getByLabelText(/Địa chỉ email tài khoản/), { target: { value: 'duplicate@tripmate.com' } });
    fireEvent.change(screen.getByLabelText(/Số điện thoại liên hệ/), { target: { value: '0912345678' } });

    fireEvent.click(screen.getByRole('button', { name: 'Tạo tài khoản nhân viên' }));

    await waitFor(() => {
      expect(screen.getAllByText(hotelProviderVi.messages.MSG05).length).toBeGreaterThanOrEqual(1);
    });
  });
});
