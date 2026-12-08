import { adminDashboardEn } from '../resources/en';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { AdminDashboard } from '../AdminDashboard';
import { AdminAnalyticsTabView } from '@/features/admin/shared/components/analytics/AdminAnalyticsTabView';
import { ADMIN_FULL_ANALYTICS } from '@/features/admin/shared/mock/analyticsFixtures';

describe('Administrator Dashboard Dedicated Tabs & Analytics', () => {
  it('shows the analytics tab when opening with ?tab=analytics', () => {
    const originalUrl = window.location.href;
    window.history.replaceState(null, '', '/admin?tab=analytics');
    try {
      render(<AdminDashboard />);
      expect(screen.getByRole('tab', { name: /Phân tích/i })).toBeTruthy();
    } finally {
      window.history.replaceState(null, '', originalUrl);
    }
  });

  it('renders charts and KPI cards when provided with an authorized analytics dataset', () => {
    render(
      <AdminAnalyticsTabView
        status="NO_DATA"
        dataset={ADMIN_FULL_ANALYTICS}
      />,
    );

    expect(screen.getByRole('heading', { level: 3, name: 'Xu hướng doanh thu' })).toBeTruthy();
    expect(screen.getByRole('heading', { level: 3, name: 'Cơ cấu doanh thu' })).toBeTruthy();

    const bookingsTab = screen.getByRole('tab', { name: 'Đặt tour' });
    fireEvent.click(bookingsTab);
    expect(screen.getByRole('heading', { level: 3, name: 'Xu hướng đặt tour' })).toBeTruthy();
    expect(screen.getByRole('heading', { level: 3, name: 'Phân bổ trạng thái đặt tour' })).toBeTruthy();
  });
});
