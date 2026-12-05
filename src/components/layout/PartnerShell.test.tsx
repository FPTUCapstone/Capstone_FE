import React from 'react';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ROUTES } from '@/lib/routes';
import { PartnerShell } from './PartnerShell';

const mockUseWebSession = vi.fn();

vi.mock('@/features/auth/session/useWebSession', () => ({
  useWebSession: () => mockUseWebSession(),
}));

vi.mock('@/components/LogoutButton', () => ({
  default: () => <button type="button">Đăng xuất</button>,
}));

describe('PartnerShell role-aware navigation', () => {
  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it('shows only Home and Sign in for unauthenticated guests without broken partner workspace links', () => {
    mockUseWebSession.mockReturnValue({ status: 'unauthenticated', context: null });
    render(
      <PartnerShell title="Đăng ký" description="Mô tả">
        <div>Form</div>
      </PartnerShell>,
    );

    expect(screen.getByRole('link', { name: 'Đăng nhập' }).getAttribute('href')).toBe(ROUTES.signIn);
    expect(screen.queryByRole('link', { name: 'Tạo mã giảm giá' })).toBeNull();
    expect(screen.queryByRole('link', { name: 'Trạng thái hồ sơ' })).toBeNull();
  });

  it('shows contract link and logout without coupon/sign-in links for AwaitingSignature TourOperator', () => {
    mockUseWebSession.mockReturnValue({
      status: 'authenticated',
      context: {
        role: 'TourOperator',
        applicationStatus: 'Approved',
        applicationUnresolved: false,
        onboardingState: 'AwaitingSignature',
      },
    });
    render(
      <PartnerShell title="Hợp đồng" description="Mô tả">
        <div>Contract</div>
      </PartnerShell>,
    );

    expect(screen.getByRole('link', { name: 'Hợp đồng đối tác' }).getAttribute('href')).toBe(ROUTES.partner.contract);
    expect(screen.getByRole('button', { name: 'Đăng xuất' })).toBeDefined();
    expect(screen.queryByRole('link', { name: 'Tạo mã giảm giá' })).toBeNull();
    expect(screen.queryByRole('link', { name: 'Đăng nhập' })).toBeNull();
  });

  it('shows application status link and logout for PendingApproval TourOperator', () => {
    mockUseWebSession.mockReturnValue({
      status: 'authenticated',
      context: {
        role: 'TourOperator',
        applicationStatus: 'PendingApproval',
        applicationUnresolved: false,
        onboardingState: 'AwaitingReview',
      },
    });
    render(
      <PartnerShell title="Hồ sơ" description="Mô tả">
        <div>Status</div>
      </PartnerShell>,
    );

    expect(screen.getByRole('link', { name: 'Trạng thái hồ sơ' }).getAttribute('href')).toBe(ROUTES.partner.application);
    expect(screen.getByRole('button', { name: 'Đăng xuất' })).toBeDefined();
    expect(screen.queryByRole('link', { name: 'Tạo mã giảm giá' })).toBeNull();
    expect(screen.queryByRole('link', { name: 'Đăng nhập' })).toBeNull();
  });
});
