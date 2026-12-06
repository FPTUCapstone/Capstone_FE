import { adminDashboardEn } from '../resources/en';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { AdminDashboard } from '../AdminDashboard';
import { AdminAnalyticsTabView } from '@/features/admin/shared/components/analytics/AdminAnalyticsTabView';
import { ADMIN_FULL_ANALYTICS } from '@/features/admin/shared/mock/analyticsFixtures';

describe('Administrator Dashboard Dedicated Tabs & Analytics', () => {
  it('shows the overview when opening an old analytics URL', () => {
    const originalUrl = window.location.href;
    window.history.replaceState(null, '', '/admin?tab=analytics');
    try {
      render(<AdminDashboard />);
      expect(screen.queryByRole('tab', { name: /Analytics|Phân tích/i })).toBeNull();
      expect(screen.getByRole('heading', { level: 2, name: adminDashboardEn.modulesHeading })).toBeTruthy();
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

    expect(screen.getByRole('heading', { level: 3, name: 'Revenue Trend' })).toBeTruthy();
    expect(screen.getByRole('heading', { level: 3, name: 'Revenue Composition' })).toBeTruthy();

    const bookingsTab = screen.getByRole('tab', { name: 'Bookings' });
    fireEvent.click(bookingsTab);
    expect(screen.getByRole('heading', { level: 3, name: 'Booking Volume Trend' })).toBeTruthy();
    expect(screen.getByRole('heading', { level: 3, name: 'Booking Status Distribution' })).toBeTruthy();
  });
});
