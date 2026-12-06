import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { StaffDashboardView } from '../StaffDashboardView';
import { StaffAnalyticsTabView } from '../StaffAnalyticsTabView';
import { STAFF_FULL_ANALYTICS } from '@/features/admin/shared/mock/analyticsFixtures';

describe('Staff Dashboard Dedicated Tabs & Analytics', () => {
  it('shows the overview when opening an old analytics URL', () => {
    const originalUrl = window.location.href;
    window.history.replaceState(null, '', '/admin/staff?tab=analytics');
    try {
      render(<StaffDashboardView />);
      expect(screen.queryByRole('tab', { name: /Analytics|Phân tích/i })).toBeNull();
      expect(screen.getByRole('heading', { level: 2, name: 'Chức năng đang hoạt động' })).toBeTruthy();
    } finally {
      window.history.replaceState(null, '', originalUrl);
    }
  });

  it('renders charts and KPI cards when provided with an authorized staff analytics dataset', () => {
    render(
      <StaffAnalyticsTabView
        status="NO_DATA"
        dataset={STAFF_FULL_ANALYTICS}
      />,
    );

    expect(screen.getByRole('heading', { level: 3, name: 'Operational Workload Trend' })).toBeTruthy();
    expect(screen.getByRole('heading', { level: 3, name: 'Workload by Task Type' })).toBeTruthy();

    const queuesTab = screen.getByRole('tab', { name: 'Queues' });
    fireEvent.click(queuesTab);
    expect(screen.getByRole('heading', { level: 3, name: 'Queue Backlog Composition' })).toBeTruthy();
    expect(screen.getByRole('heading', { level: 3, name: 'Queue Intake vs Clearance' })).toBeTruthy();
  });
});
