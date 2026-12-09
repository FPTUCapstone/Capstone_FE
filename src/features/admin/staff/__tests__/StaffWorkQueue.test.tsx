import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';

import { StaffWorkQueue } from '../components/StaffWorkQueue';
import { fetchPendingOperatorApplicationCount } from '@/features/admin/tour-operator-applications/api/tourOperatorApplicationApi';
import { fetchModerationQueue } from '@/features/admin/tour-reviews/services/pendingChangeModerationApi';
import { fetchActiveTrips } from '@/features/admin/active-trips/activeTripsService';
import type { ModerationQueuePage } from '@/features/admin/tour-reviews/services/pendingChangeModerationApi';
import type { ActiveTripsResponse } from '@/features/admin/active-trips/activeTrips';

vi.mock('@/features/admin/tour-operator-applications/api/tourOperatorApplicationApi', () => ({
  fetchPendingOperatorApplicationCount: vi.fn(),
}));
vi.mock('@/features/admin/tour-reviews/services/pendingChangeModerationApi', () => ({ fetchModerationQueue: vi.fn() }));
vi.mock('@/features/admin/active-trips/activeTripsService', () => ({ fetchActiveTrips: vi.fn() }));

function tile(name: RegExp) {
  return screen.getByRole('listitem', { name });
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(fetchPendingOperatorApplicationCount).mockResolvedValue(4);
  vi.mocked(fetchModerationQueue).mockResolvedValue({ items: [], totalCount: 7, page: 1, pageSize: 20 } as unknown as ModerationQueuePage);
  vi.mocked(fetchActiveTrips).mockResolvedValue({ items: [], totalCount: 2, pageNumber: 1, pageSize: 20, totalPages: 1 } as unknown as ActiveTripsResponse);
});

describe('TM-243 Staff work queue', () => {
  it('shows the three pending queues with counts and links to each workspace', async () => {
    render(<StaffWorkQueue />);

    expect(screen.getByRole('heading', { name: 'Việc đang chờ' })).toBeDefined();

    const applications = tile(/Hồ sơ Tour Operator chờ duyệt/);
    expect(await within(applications).findByText('4')).toBeDefined();
    expect(within(applications).getByRole('link').getAttribute('href')).toBe('/admin/tour-operator-applications');

    const tours = tile(/Tour chờ kiểm duyệt/);
    expect(await within(tours).findByText('7')).toBeDefined();
    expect(within(tours).getByRole('link').getAttribute('href')).toBe('/admin/tours/reviews');

    const trips = tile(/Chuyến đi có cảnh báo chưa xử lý/);
    expect(await within(trips).findByText('2')).toBeDefined();
    expect(within(trips).getByRole('link').getAttribute('href')).toBe('/admin/trips/active?alertState=WithOpenAlerts');
  });

  it('asks only for pending applications, the first moderation page and trips with open alerts', async () => {
    render(<StaffWorkQueue />);
    await screen.findByText('2');

    expect(fetchModerationQueue).toHaveBeenCalledWith({ page: 1, keyword: '' }, expect.any(AbortSignal));
    expect(fetchActiveTrips).toHaveBeenCalledWith(
      expect.objectContaining({ alertState: 'WithOpenAlerts', pageNumber: 1, keyword: '' }),
      expect.any(AbortSignal),
    );
    expect(fetchPendingOperatorApplicationCount).toHaveBeenCalledWith(expect.any(AbortSignal));
  });

  it('marks only the failed queue as unavailable and keeps the others', async () => {
    vi.mocked(fetchModerationQueue).mockRejectedValue(new Error('down'));
    render(<StaffWorkQueue />);

    const tours = tile(/Tour chờ kiểm duyệt/);
    expect(await within(tours).findByText('Không tải được')).toBeDefined();
    expect(within(tours).getByText('—')).toBeDefined();
    expect(await within(tile(/Hồ sơ Tour Operator chờ duyệt/)).findByText('4')).toBeDefined();
    expect(await within(tile(/Chuyến đi có cảnh báo chưa xử lý/)).findByText('2')).toBeDefined();
  });

  it('shows a loading placeholder before counts arrive', () => {
    vi.mocked(fetchPendingOperatorApplicationCount).mockReturnValue(new Promise(() => {}));
    vi.mocked(fetchModerationQueue).mockReturnValue(new Promise(() => {}));
    vi.mocked(fetchActiveTrips).mockReturnValue(new Promise(() => {}));
    render(<StaffWorkQueue />);

    expect(within(tile(/Tour chờ kiểm duyệt/)).getByText('…')).toBeDefined();
  });
});
