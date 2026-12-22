import React from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { InfeasibleScheduleDialog } from '../components/InfeasibleScheduleDialog';
import type { SelectablePoi } from '../services/placeSearchApi';
import { parsePlanFeasibilityResponse, type PlanOptionDto } from '../types/schedulingTypes';

const MUSEUM: SelectablePoi = {
  id: 12,
  name: 'Bảo tàng Điêu khắc Chăm',
  categoryName: 'Bảo tàng',
  address: null,
  latitude: 16,
  longitude: 108,
};

const startLater: PlanOptionDto = {
  kind: 'StartLater',
  startAtUtc: '2026-12-22T02:30:00Z',
  availableMinutes: 180,
  mandatoryPoiIds: [12],
  allowShorterVisits: false,
  budgetVnd: null,
  endAtUtc: '2026-12-22T05:20:00Z',
  droppedPoiIds: [],
};

describe('UC-10 D5: start later and open days', () => {
  afterEach(cleanup);

  it('reads the StartLater offer and the days a place opens', () => {
    const parsed = parsePlanFeasibilityResponse({
      feasible: false,
      requiredMinutes: null,
      options: [{ ...startLater, kind: 'StartLater' }, { ...startLater, kind: 'SomethingNew' }],
      blockedPlaces: [
        { poiId: 12, poiName: 'Bảo tàng', reason: 'ClosedThatDay', closesAt: null, openDays: [3, 0, 9] },
        { poiId: 13, poiName: 'Cầu', reason: 'Unreachable', closesAt: null, openDays: null },
      ],
    });

    expect(parsed?.options.map((option) => option.kind)).toEqual(['StartLater']);
    expect(parsed?.blockedPlaces[0].openDays).toEqual([3, 0]);
    expect(parsed?.blockedPlaces[1].openDays).toBeNull();
  });

  it('names the days a place closed that day opens, Monday first', () => {
    render(
      <InfeasibleScheduleDialog
        message="Không xếp được."
        feasibility={{
          feasible: false,
          requiredMinutes: null,
          options: [],
          blockedPlaces: [{ poiId: 12, poiName: MUSEUM.name, reason: 'ClosedThatDay', closesAt: null, openDays: [0, 3, 4] }],
        }}
        selectedMandatoryPois={[MUSEUM]}
        tomorrowWindowLabel="08:00 – 17:00"
        isNextDayOfSelected={false}
        onDropPois={vi.fn()}
        onScheduleTomorrow={vi.fn()}
        onClose={vi.fn()}
      />,
    );

    expect(screen.getByText('Đóng cửa ngày bạn chọn · Mở cửa: Thứ 4, Thứ 5, Chủ nhật')).toBeDefined();
  });

  it('offers to start later at the time the server found', () => {
    const onStartLater = vi.fn();
    render(
      <InfeasibleScheduleDialog
        message="Không xếp được."
        feasibility={{ feasible: false, requiredMinutes: null, options: [startLater], blockedPlaces: [] }}
        selectedMandatoryPois={[MUSEUM]}
        tomorrowWindowLabel="08:00 – 17:00"
        isNextDayOfSelected={false}
        onDropPois={vi.fn()}
        onScheduleTomorrow={vi.fn()}
        onStartLater={onStartLater}
        onClose={vi.fn()}
      />,
    );

    fireEvent.click(screen.getByTestId('infeasible-start-later-button'));

    expect(screen.getByTestId('infeasible-start-later-button').textContent).toContain('Bắt đầu muộn hơn (09:30)');
    expect(onStartLater).toHaveBeenCalledWith(startLater);
  });
});
