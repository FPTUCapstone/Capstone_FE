import React from 'react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, waitFor, fireEvent, within, cleanup } from '@testing-library/react';
import { NextRequest } from 'next/server';
import { AuditLogTable } from '@/features/admin/audit-logs/components/AuditLogTable';
import { OperatorComplaintListScreen } from '@/features/operator/post-trip-complaints/OperatorComplaintListScreen';
import {
  fetchOperatorComplaints,
  OperatorComplaintError,
} from '@/features/operator/post-trip-complaints/operatorPostTripComplaintsService';
import { AuthStorage } from '@/features/auth/session/authSession';
import LogoutButton from '@/components/LogoutButton';
import { POST as logoutSessionRoute } from '../../../app/api/auth/session/logout/route';

const routerMocks = vi.hoisted(() => ({
  replace: vi.fn(),
  refresh: vi.fn(),
}));

const backendMocks = vi.hoisted(() => ({
  fetchBackend: vi.fn(),
}));

vi.mock('next/navigation', () => ({
  useRouter: () => ({
    replace: routerMocks.replace,
    refresh: routerMocks.refresh,
  }),
}));

vi.mock('@/lib/server/backend', () => ({
  fetchBackend: backendMocks.fetchBackend,
}));

vi.mock('@/features/operator/post-trip-complaints/operatorPostTripComplaintsService', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/features/operator/post-trip-complaints/operatorPostTripComplaintsService')>();
  return {
    ...actual,
    fetchOperatorComplaints: vi.fn(),
  };
});

describe('Report 5 Pending UAT — Web FE Verification', () => {
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    vi.resetAllMocks();
    AuthStorage.clear();
  });

  // [33] UC-64 F5-TC9: AuditLogTable empty state when no audit entry matches criteria
  it('UC-64 F5-TC9: AuditLogTable renders MSG128 empty state when items is empty', () => {
    render(<AuditLogTable items={[]} isLoading={false} />);

    expect(screen.getByText('No records found matching your criteria.')).toBeTruthy();
    expect(screen.getByText(/Try adjusting your search query/i)).toBeTruthy();
  });

  // [37] UC-69 F4-TC9: OperatorComplaintListScreen renders list, empty state, filter, and error retry
  it('UC-69 F4-TC9: OperatorComplaintListScreen displays complaints and filters by status', async () => {
    const mockedFetch = vi.mocked(fetchOperatorComplaints);
    mockedFetch
      .mockResolvedValueOnce({
        items: [
          {
            complaintId: 42,
            bookingId: 100,
            bookingCode: 'TM-2026-0042',
            tourTitle: 'Ba Na Hills Sunset Tour',
            reasonCategory: 'ServiceNotDelivered',
            status: 'AwaitingOperatorResponse',
            refundableAmount: 1_200_000,
            evidenceCount: 2,
            submittedAtUtc: '2026-11-18T02:00:00Z',
            responseDeadlineUtc: '2026-11-21T02:00:00Z',
          },
        ],
        totalCount: 1,
        page: 1,
        pageSize: 20,
      })
      .mockResolvedValueOnce({
        items: [],
        totalCount: 0,
        page: 1,
        pageSize: 20,
      });

    render(<OperatorComplaintListScreen />);

    expect(await screen.findByText('TM-2026-0042')).toBeTruthy();
    expect(screen.getByText('Ba Na Hills Sunset Tour')).toBeTruthy();
    expect(screen.getByText('2 tệp bằng chứng')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Xem' }).getAttribute('href')).toBe(
      '/partner/post-trip-complaints/42',
    );

    fireEvent.change(screen.getByLabelText('Trạng thái'), { target: { value: 'Resolved' } });

    await waitFor(() => {
      expect(mockedFetch).toHaveBeenLastCalledWith(1, 'Resolved', expect.any(AbortSignal));
    });
    expect(await screen.findByText('Không có khiếu nại nào.')).toBeTruthy();
  });

  it('UC-69 F4-TC9: OperatorComplaintListScreen shows error alert and recovers on Retry', async () => {
    const mockedFetch = vi.mocked(fetchOperatorComplaints);
    mockedFetch
      .mockRejectedValueOnce(new OperatorComplaintError(503, undefined, 'Service temporarily unavailable'))
      .mockResolvedValueOnce({
        items: [],
        totalCount: 0,
        page: 1,
        pageSize: 20,
      });

    render(<OperatorComplaintListScreen />);

    expect(await screen.findByText('Service temporarily unavailable')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Thử lại' }));

    expect(await screen.findByText('Không có khiếu nại nào.')).toBeTruthy();
    expect(mockedFetch).toHaveBeenCalledTimes(2);
  });

  // [Fixed Issue 2] UC-05 F5-TC8: Client session & cookies cleared even when server-side invalidation fails (BR-13)
  it('UC-05 F5-TC8: Next.js BFF /api/auth/session/logout expires refresh cookies even when backend returns 500 or network error', async () => {
    backendMocks.fetchBackend.mockRejectedValueOnce(new Error('ECONNREFUSED'));
    const req = new NextRequest('http://localhost:3000/api/auth/session/logout', {
      method: 'POST',
      headers: { cookie: 'tripmate_refresh=active-refresh-token' },
    });

    const res = await logoutSessionRoute(req);

    expect(res.status).toBe(200);
    expect(backendMocks.fetchBackend).toHaveBeenCalledWith(
      '/api/v1/auth/web/logout',
      expect.objectContaining({ method: 'POST' }),
    );
    const setCookieHeader = res.headers.get('set-cookie') ?? '';
    expect(setCookieHeader).toContain('tripmate_refresh=; Path=/api/v1/auth; Max-Age=0');
    expect(setCookieHeader).toContain('tripmate_refresh=; Path=/; Max-Age=0');
  });

  it('UC-05 F5-TC8: LogoutButton clears AuthStorage and redirects to /sign-in when logout endpoint fails with network error or 500 (BR-13)', async () => {
    AuthStorage.accept({
      userId: 42,
      email: 'traveler@example.com',
      fullName: 'UAT Traveler',
      role: 'Traveler',
      status: 'Active',
      applicationStatus: null,
      accessToken: 'uat-access-token',
      accessTokenExpiresAtUtc: '2099-01-01T00:00:00Z',
    }, false);
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')));

    render(<LogoutButton />);
    fireEvent.click(screen.getByRole('button', { name: /Đăng xuất/i }));
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Đăng xuất' }));

    await waitFor(() => expect(routerMocks.replace).toHaveBeenCalledWith('/sign-in'));
    expect(routerMocks.refresh).toHaveBeenCalledTimes(1);
    expect(AuthStorage.getContext()).toBeNull();
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});
