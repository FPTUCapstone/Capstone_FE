import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

let mockPathname = '/admin/tours/reviews';

vi.mock('next/navigation', () => ({
  usePathname: () => mockPathname,
  useRouter: () => ({ replace: vi.fn(), refresh: vi.fn() }),
}));

import { AdminBreadcrumbs } from '../AdminBreadcrumbs';
import { AdminConsoleShell } from '../AdminConsoleShell';
import { AdminRoleBadge } from '../AdminRoleBadge';
import { AdminSidebar } from '../AdminSidebar';
import { AdminTopbar } from '../AdminTopbar';

describe('Batch E1 — Administration Shell Components', () => {
  describe('AdminRoleBadge', () => {
    it('renders Staff role badge with Sage styling and Vietnamese role label', () => {
      render(<AdminRoleBadge role="Staff" />);
      const badge = screen.getByTestId('admin-role-badge');
      expect(badge.textContent).toContain('NHÂN VIÊN');
      expect(badge.className).toContain('bg-[#E8F0EA]');
    });

    it('renders Administrator role badge with Copper styling and Vietnamese role label', () => {
      render(<AdminRoleBadge role="Administrator" />);
      const badge = screen.getByTestId('admin-role-badge');
      expect(badge.textContent).toContain('QUẢN TRỊ VIÊN');
      expect(badge.className).toContain('bg-[#F7EBE5]');
    });
  });

  describe('AdminBreadcrumbs', () => {
    it('renders breadcrumbs trail mapping path segments', () => {
      render(<AdminBreadcrumbs role="Staff" />);
      const nav = screen.getByRole('navigation', { name: 'Đường dẫn' });
      expect(nav).toBeTruthy();
      expect(screen.getByText('Tour')).toBeTruthy();
      expect(screen.getByText('Hàng đợi kiểm duyệt')).toBeTruthy();
    });

    it.each([
      ['/admin/catalogue/points-of-interest/new', 'Tạo mới'],
      ['/admin/catalogue/points-of-interest/8/edit', 'Chỉnh sửa'],
    ])('translates POI breadcrumbs for %s while preserving their route links', (path, currentLabel) => {
      mockPathname = path;
      render(<AdminBreadcrumbs role="Administrator" />);

      expect(screen.getByText('Danh mục')).toBeTruthy();
      expect(screen.getByText('Địa điểm tham quan')).toBeTruthy();
      expect(screen.getByText(currentLabel)).toBeTruthy();
      expect(screen.getByRole('link', { name: 'Danh mục' }).getAttribute('href')).toBe('/admin/catalogue');
      expect(screen.getByRole('link', { name: 'Địa điểm tham quan' }).getAttribute('href')).toBe('/admin/catalogue/points-of-interest');
    });
  });

  describe('AdminBreadcrumbs for service refunds (TM-231 S6)', () => {
    it('labels the service refunds trail in Vietnamese and keeps the links', () => {
      mockPathname = '/admin/service-bookings/refunds';
      render(<AdminBreadcrumbs role="Staff" />);
      expect(screen.getByText('Đặt dịch vụ')).toBeTruthy();
      expect(screen.getByText('Hoàn tiền')).toBeTruthy();
      expect(screen.getByRole('link', { name: 'Đặt dịch vụ' }).getAttribute('href')).toBe('/admin/service-bookings');
    });
  });

  describe('AdminSidebar', () => {
    it('shows the pending service refunds entry to Staff only', () => {
      const { unmount } = render(<AdminSidebar role="Staff" collapsed={false} onToggleCollapse={() => undefined} mobileOpen={false} onCloseMobile={() => undefined} />);
      const link = screen.getByRole('link', { name: /Hoàn tiền dịch vụ/i });
      expect(link.getAttribute('href')).toBe('/admin/service-bookings/refunds');
      unmount();
      render(<AdminSidebar role="Administrator" collapsed={false} onToggleCollapse={() => undefined} mobileOpen={false} onCloseMobile={() => undefined} />);
      expect(screen.queryByRole('link', { name: /Hoàn tiền dịch vụ/i })).toBeNull();
    });

    it('renders role-specific menu items for Staff', () => {
      render(
        <AdminSidebar
          role="Staff"
          collapsed={false}
          onToggleCollapse={vi.fn()}
          mobileOpen={false}
          onCloseMobile={vi.fn()}
        />,
      );

      expect(screen.getByRole('link', { name: /Vận hành nhân viên/i })).toBeTruthy();
      expect(screen.getByRole('link', { name: /Hồ sơ nhà điều hành/i })).toBeTruthy();
      expect(screen.getByRole('link', { name: /Kiểm duyệt tour/i })).toBeTruthy();
      expect(screen.getAllByRole('link', { name: /Đối soát hoa hồng/i })).toHaveLength(2);
      expect(screen.getByRole('link', { name: /Tạo địa điểm/i })).toBeTruthy();
    });

    it('renders governance menu items for Administrator', () => {
      render(
        <AdminSidebar
          role="Administrator"
          collapsed={false}
          onToggleCollapse={vi.fn()}
          mobileOpen={false}
          onCloseMobile={vi.fn()}
        />,
      );

      expect(screen.getByRole('link', { name: /Trung tâm điều khiển/i })).toBeTruthy();
      expect(screen.getByRole('link', { name: /Quản trị người dùng/i })).toBeTruthy();
      expect(screen.getByRole('link', { name: /Báo cáo thống kê/i })).toBeTruthy();
      expect(screen.queryByRole('link', { name: /Algorithm Config/i })).toBeNull();
      expect(screen.queryByRole('link', { name: /Không gian nhân viên/i })).toBeNull();
      expect(screen.getByRole('link', { name: /Nhật ký kiểm tra/i })).toBeTruthy();
    });

    it('triggers toggle collapse callback when toggle button is clicked', () => {
      const toggleMock = vi.fn();
      render(
        <AdminSidebar
          role="Staff"
          collapsed={false}
          onToggleCollapse={toggleMock}
          mobileOpen={false}
          onCloseMobile={vi.fn()}
        />,
      );

      const collapseBtn = screen.getByRole('button', { name: /Thu gọn thanh bên/i });
      fireEvent.click(collapseBtn);
      expect(toggleMock).toHaveBeenCalled();
    });

    it('activates only Create POI when on /admin/catalogue/points-of-interest/new, not POI Catalog', () => {
      mockPathname = '/admin/catalogue/points-of-interest/new';
      render(
        <AdminSidebar
          role="Staff"
          collapsed={false}
          onToggleCollapse={vi.fn()}
          mobileOpen={false}
          onCloseMobile={vi.fn()}
        />,
      );

      const createPoiLink = screen.getByRole('link', { name: /Tạo địa điểm/i });
      const poiCatalogLink = screen.getByRole('link', { name: /Danh mục địa điểm/i });

      expect(createPoiLink.className).toContain('bg-[#174B4A]');
      expect(poiCatalogLink.className).not.toContain('bg-[#174B4A]');
      mockPathname = '/admin/tours/reviews';
    });

    it('renders compact TripMate wordmark with single Admin badge in expanded sidebar and icon-only when collapsed', () => {
      const { rerender } = render(
        <AdminSidebar
          role="Administrator"
          collapsed={false}
          onToggleCollapse={vi.fn()}
          mobileOpen={false}
          onCloseMobile={vi.fn()}
        />,
      );

      const brandLink = screen.getByRole('link', { name: 'Trang chủ quản trị TripMate' });
      expect(brandLink.textContent).toContain('TripMate');
      expect(brandLink.textContent).toContain('Quản trị');
      expect(screen.queryByText('Quản trị TripMate')).toBeNull();
      expect(brandLink.parentElement?.className).toContain('h-16');

      rerender(
        <AdminSidebar
          role="Administrator"
          collapsed={true}
          onToggleCollapse={vi.fn()}
          mobileOpen={false}
          onCloseMobile={vi.fn()}
        />,
      );

      const collapsedBrandLink = screen.getByRole('link', { name: 'Trang chủ quản trị TripMate' });
      expect(collapsedBrandLink.querySelector('svg')).not.toBeNull();
      expect(screen.queryByText('TripMate')).toBeNull();
      expect(screen.queryByText('Quản trị')).toBeNull();
    });

    it('integrates mobile close button cleanly inside mobile drawer header', () => {
      const closeMobileMock = vi.fn();
      render(
        <AdminSidebar
          role="Administrator"
          collapsed={false}
          onToggleCollapse={vi.fn()}
          mobileOpen={true}
          onCloseMobile={closeMobileMock}
        />,
      );

      const closeButtons = screen.getAllByRole('button', { name: 'Đóng ngăn điều hướng' });
      expect(closeButtons).toHaveLength(1);
      fireEvent.click(closeButtons[0]);
      expect(closeMobileMock).toHaveBeenCalledTimes(1);
    });
  });

  describe('AdminTopbar', () => {
    it('renders breadcrumbs, role badge, messages link, security link, and hamburger button', () => {
      const openMobileMock = vi.fn();
      render(<AdminTopbar role="Staff" onOpenMobileSidebar={openMobileMock} />);

      expect(screen.getByRole('button', { name: /Mở ngăn điều hướng/i })).toBeTruthy();
      expect(screen.getByTestId('admin-role-badge')).toBeTruthy();
      expect(screen.getByRole('link', { name: 'Tin nhắn' }).getAttribute('href')).toBe('/admin/messages');
      expect(screen.getByTitle('Bảo mật tài khoản & mật khẩu')).toBeTruthy();

      fireEvent.click(screen.getByRole('button', { name: /Mở ngăn điều hướng/i }));
      expect(openMobileMock).toHaveBeenCalled();
    });

    it('renders Tin nhắn navigation for both Staff and Administrator in AdminSidebar and translates /admin/messages breadcrumb', () => {
      mockPathname = '/admin/messages';
      const { rerender } = render(
        <AdminSidebar
          role="Staff"
          collapsed={false}
          onToggleCollapse={vi.fn()}
          mobileOpen={false}
          onCloseMobile={vi.fn()}
        />,
      );
      expect(screen.getByRole('link', { name: 'Tin nhắn' }).getAttribute('href')).toBe('/admin/messages');

      rerender(
        <AdminSidebar
          role="Administrator"
          collapsed={false}
          onToggleCollapse={vi.fn()}
          mobileOpen={false}
          onCloseMobile={vi.fn()}
        />,
      );
      expect(screen.getByRole('link', { name: 'Tin nhắn' }).getAttribute('href')).toBe('/admin/messages');

      render(<AdminBreadcrumbs role="Administrator" />);
      expect(screen.getAllByText('Tin nhắn').length).toBeGreaterThanOrEqual(2);
      mockPathname = '/admin/tours/reviews';
    });
  });

  describe('AdminConsoleShell', () => {
    it('renders full shell layout with children in main canvas', () => {
      render(
        <AdminConsoleShell role="Administrator">
          <div data-testid="test-child-content">Workspace Content</div>
        </AdminConsoleShell>,
      );

      expect(screen.getByTestId('test-child-content')).toBeTruthy();
      expect(screen.getByRole('main')).toBeTruthy();
      expect(screen.getByRole('complementary', { name: 'Thanh bên quản trị' })).toBeTruthy();
    });
  });
});
