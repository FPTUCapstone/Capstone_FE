import { ROUTES } from '@/lib/routes';
import { render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));
vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace: vi.fn(), refresh: vi.fn() }),
}));

import { AdminNavigation } from '@/components/navigation/AdminNavigation';
import { AdminAccessDeniedView } from '@/features/admin/staff/components/AdminAccessDeniedView';
import { StaffDashboardView } from '@/features/admin/staff/components/StaffDashboardView';
import { adminStaffEn } from '@/features/admin/staff/resources/en';
import { createAdminSessionSeal, parseAdminRoleFromToken } from '@/lib/server/adminSession';

const VIETNAMESE_DIACRITIC_REGEX =
  /[àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđ]/i;

const TEST_SESSION_SECRET = Buffer.from('0123456789abcdef0123456789abcdef', 'utf8').toString(
  'base64url',
);

function createJwtWithRole(role: string, claimKey = 'role'): string {
  const header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
  const payload = Buffer.from(JSON.stringify({ sub: '15', [claimKey]: role })).toString('base64url');
  return `${header}.${payload}.signature`;
}

describe('Screen #35 StaffDashboardView and Administration Role Foundation', () => {
  it('renders Screen #35 Staff Operations Dashboard with Vietnamese resource-backed copy', () => {
    const { container } = render(
      <>
        <AdminNavigation role="Staff" />
        <StaffDashboardView />
      </>,
    );

    expect(
      screen.getByRole('heading', { level: 1, name: adminStaffEn.staffDashboard.title }),
    ).toBeTruthy();
    expect(screen.getByText(adminStaffEn.staffDashboard.eyebrow)).toBeTruthy();
    expect(screen.getByText(adminStaffEn.staffDashboard.availableSectionTitle)).toBeTruthy();
    expect(screen.getByRole('heading', { level: 1, name: 'Tổng quan vận hành' })).toBeTruthy();
    expect(container.textContent ?? '').not.toMatch(/\b(?:BR-\d+|MSG\d+|StaffOrAdministrator|AdministratorOnly)\b/);
  });

  it('links Staff dashboard cards to the current operational screens', () => {
    const { container } = render(<StaffDashboardView />);

    const activeSection = screen.getByRole('region', {
      name: adminStaffEn.staffDashboard.availableSectionTitle,
    });
    expect(
      within(activeSection).getByRole('link', { name: /Mở cài đặt bảo mật/i }).getAttribute('href'),
    ).toBe('/admin/account/security');
    expect(within(activeSection).queryByRole('link', { name: /Inspect Application Workspace/i })).toBeNull();
    expect(within(activeSection).queryByRole('link', { name: /Open Review Queue/i })).toBeNull();
    expect(
      within(activeSection).getByRole('link', { name: /Mở trang tạo điểm tham quan/i }).getAttribute('href'),
    ).toBe('/admin/catalogue/points-of-interest/new');
    expect(
      within(activeSection).getByRole('link', { name: /Mở danh sách đặt chỗ/i }).getAttribute('href'),
    ).toBe('/admin/bookings');
    expect(
      within(activeSection).getByRole('link', { name: /Mở danh sách đối soát/i }).getAttribute('href'),
    ).toBe('/admin/refund-reconciliation');
    expect(container.innerHTML).not.toContain('/admin/tour-operator-applications/1');

    const links = [
      ['Mở danh sách kiểm duyệt', ROUTES.admin.tourReviews],
      ['Mở danh sách hồ sơ', ROUTES.admin.tourOperatorApplications],
      ['Mở danh sách người dùng', ROUTES.admin.users],
      ['Mở danh mục tuyến đường', ROUTES.admin.routesList],
      ['Mở danh sách chuyến đi', ROUTES.admin.activeTrips],
      ['Mở nội dung trang chủ', ROUTES.admin.landingContent],
    ];
    for (const [name, href] of links) {
      expect(within(activeSection).getByRole('link', { name }).getAttribute('href')).toBe(href);
    }
    expect(screen.queryByText('Chức năng đang chờ triển khai')).toBeNull();
    expect(screen.queryByText('Xét duyệt quyết toán')).toBeNull();
  });

  it('hides Administrator-only and non-Staff-ready navigation items when rendered for a Staff actor and shows them for an Administrator actor', () => {
    const { unmount } = render(<AdminNavigation role="Staff" />);
    const staffNav = screen.getByRole('navigation', { name: adminStaffEn.navigation.navAriaLabel });

    expect(within(staffNav).getByRole('link', { name: adminStaffEn.navigation.staffDashboard })).toBeTruthy();
    expect(within(staffNav).queryByRole('link', { name: adminStaffEn.navigation.adminDashboard })).toBeNull();
    expect(within(staffNav).getByRole('link', { name: adminStaffEn.navigation.createPoi })).toBeTruthy();
    expect(within(staffNav).getByRole('link', { name: adminStaffEn.navigation.tourReviews })).toBeTruthy();
    expect(within(staffNav).getByRole('link', { name: 'Active Trips' })).toBeTruthy();
    expect(within(staffNav).queryByRole('link', { name: adminStaffEn.navigation.statisticalReports })).toBeNull();
    expect(within(staffNav).queryByRole('link', { name: adminStaffEn.navigation.algorithmSettings })).toBeNull();
    expect(within(staffNav).queryByRole('link', { name: adminStaffEn.navigation.auditLogs })).toBeNull();

    unmount();

    render(<AdminNavigation role="Administrator" />);
    const adminNav = screen.getByRole('navigation', { name: adminStaffEn.navigation.navAriaLabel });
    expect(within(adminNav).getByRole('link', { name: adminStaffEn.navigation.adminDashboard })).toBeTruthy();
    expect(within(adminNav).queryByRole('link', { name: adminStaffEn.navigation.staffDashboard })).toBeNull();
    // TM-228: Tour Reviews and Active Trips are Staff-only operational screens (SRS §B);
    // Administrator must not see them (previously shown in error).
    expect(within(adminNav).queryByRole('link', { name: adminStaffEn.navigation.tourReviews })).toBeNull();
    expect(within(adminNav).queryByRole('link', { name: 'Active Trips' })).toBeNull();
    expect(within(adminNav).queryByRole('link', { name: adminStaffEn.navigation.createPoi })).toBeNull();
    expect(within(adminNav).getByRole('link', { name: adminStaffEn.navigation.statisticalReports })).toBeTruthy();
    expect(
      within(adminNav).getByRole('link', { name: adminStaffEn.navigation.statisticalReports }).getAttribute('href'),
    ).toBe('/admin/reports');
    expect(within(adminNav).queryByRole('link', { name: adminStaffEn.navigation.algorithmSettings })).toBeNull();
    expect(within(adminNav).getByRole('link', { name: adminStaffEn.navigation.auditLogs })).toBeTruthy();
  });

  it('renders semantic English AdminAccessDeniedView with a link back to /admin/staff', () => {
    const { container } = render(<AdminAccessDeniedView />);

    expect(
      screen.getByRole('heading', { level: 1, name: adminStaffEn.accessDenied.title }),
    ).toBeTruthy();
    const staffLink = screen.getByRole('link', {
      name: adminStaffEn.accessDenied.returnToStaffButton,
    });
    expect(staffLink.getAttribute('href')).toBe('/admin/staff');
    expect(container.textContent ?? '').not.toMatch(VIETNAMESE_DIACRITIC_REGEX);
  });

  it('requires a valid BFF HMAC session seal to resolve Staff or Administrator roles and rejects unsealed or non-administration tokens', () => {
    const nowMs = Date.parse('2026-10-09T02:00:00.000Z');
    const expiresAt = new Date(nowMs + 10 * 60 * 1000);
    const staffToken = createJwtWithRole('Staff');
    const adminToken = createJwtWithRole('Administrator');

    const staffSeal = createAdminSessionSeal({
      token: staffToken,
      role: 'Staff',
      expiresAt,
      nowMs,
      secret: TEST_SESSION_SECRET,
    })!;
    const adminSeal = createAdminSessionSeal({
      token: adminToken,
      role: 'Administrator',
      expiresAt,
      nowMs,
      secret: TEST_SESSION_SECRET,
    })!;

    expect(
      parseAdminRoleFromToken(staffToken, staffSeal.seal, {
        nowMs: nowMs + 1000,
        secret: TEST_SESSION_SECRET,
      }),
    ).toBe('Staff');
    expect(
      parseAdminRoleFromToken(adminToken, adminSeal.seal, {
        nowMs: nowMs + 1000,
        secret: TEST_SESSION_SECRET,
      }),
    ).toBe('Administrator');

    // Unsealed tokens, hardcoded strings, and non-administration roles fail closed
    expect(parseAdminRoleFromToken(staffToken)).toBeNull();
    expect(parseAdminRoleFromToken(adminToken)).toBeNull();
    expect(parseAdminRoleFromToken('staff-only-token')).toBeNull();
    expect(parseAdminRoleFromToken('server-only-token')).toBeNull();
    expect(parseAdminRoleFromToken(createJwtWithRole('Traveler'))).toBeNull();
    expect(parseAdminRoleFromToken(createJwtWithRole('TourOperator'))).toBeNull();
    expect(parseAdminRoleFromToken('')).toBeNull();
    expect(parseAdminRoleFromToken(null)).toBeNull();
  });
});
