import React from 'react';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { PreTripCheckBanner } from '../components/PreTripCheckBanner';
import type { PreTripCheckDto } from '../types/schedulingTypes';

const CHECK: PreTripCheckDto = {
  itineraryId: 42,
  date: '2026-12-10',
  timeZoneId: 'Asia/Ho_Chi_Minh',
  checkedAtUtc: '2026-12-09T12:00:00Z',
  weatherAvailable: true,
  stops: [
    {
      itineraryItemId: 9,
      poiId: 41,
      name: 'Bãi biển Mỹ Khê',
      risks: [{ code: 'pre_trip.storm', severity: 'Warning', text: 'Dự báo có dông hoặc mưa to' }],
    },
    {
      itineraryItemId: 10,
      poiId: 42,
      name: 'Bảo tàng Chăm',
      risks: [{ code: 'pre_trip.poi_closed', severity: 'Warning', text: 'Điểm này có thể đóng cửa vào giờ bạn đến' }],
    },
  ],
  tips: [],
};

describe('PreTripCheckBanner (TM-234)', () => {
  afterEach(cleanup);

  it('lists each flagged stop with its risk and the matching replace action', () => {
    const onFindIndoor = vi.fn();
    const onFindReplacement = vi.fn();

    render(
      <PreTripCheckBanner
        check={CHECK}
        canReplace
        onFindIndoor={onFindIndoor}
        onFindReplacement={onFindReplacement}
      />,
    );

    const banner = screen.getByRole('region', { name: 'Kiểm tra trước chuyến đi' });
    expect(within(banner).getByText('Lịch trình ngày 10/12 cần xem lại')).toBeTruthy();
    const beach = within(banner).getByText('Bãi biển Mỹ Khê').closest('li')!;
    expect(within(beach).getByText('Dự báo có dông hoặc mưa to')).toBeTruthy();
    fireEvent.click(within(beach).getByRole('button', { name: 'Tìm điểm trong nhà thay Bãi biển Mỹ Khê' }));
    expect(onFindIndoor).toHaveBeenCalledWith(9);

    const museum = within(banner).getByText('Bảo tàng Chăm').closest('li')!;
    fireEvent.click(within(museum).getByRole('button', { name: 'Tìm điểm thay thế cho Bảo tàng Chăm' }));
    expect(onFindReplacement).toHaveBeenCalledWith(10);
    expect(within(museum).queryByRole('button', { name: /trong nhà/ })).toBeNull();
  });

  it('hides the replace actions when the stops cannot be changed (manual itinerary or not the owner)', () => {
    render(<PreTripCheckBanner check={CHECK} canReplace={false} onFindIndoor={vi.fn()} onFindReplacement={vi.fn()} />);

    expect(screen.getByText('Bãi biển Mỹ Khê')).toBeTruthy();
    expect(screen.queryAllByRole('button')).toHaveLength(0);
  });

  it('says when the forecast could not be checked', () => {
    render(
      <PreTripCheckBanner
        check={{ ...CHECK, weatherAvailable: false, stops: [CHECK.stops[1]] }}
        canReplace
        onFindIndoor={vi.fn()}
        onFindReplacement={vi.fn()}
      />,
    );

    expect(screen.getByText('Chưa kiểm tra được dự báo thời tiết; chỉ kiểm tra giờ mở cửa.')).toBeTruthy();
  });

  it('renders nothing when no stop is flagged', () => {
    const { container } = render(
      <PreTripCheckBanner check={{ ...CHECK, stops: [] }} canReplace onFindIndoor={vi.fn()} onFindReplacement={vi.fn()} />,
    );

    expect(container.innerHTML).toBe('');
  });
});
