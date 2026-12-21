import React from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { InfeasibleScheduleDialog } from '../components/InfeasibleScheduleDialog';
import type { SelectablePoi } from '../services/placeSearchApi';
import type { PlanFeasibilityDto, PlanOptionDto } from '../types/schedulingTypes';

const poi = (id: number, name: string): SelectablePoi => ({
  id,
  name,
  categoryName: 'Giải trí',
  address: null,
  latitude: 16,
  longitude: 108,
});
const BA_NA = poi(7, 'Khu du lịch Bà Nà');
const VINWONDERS = poi(4882, 'VinWonders Nam Hội An');

const dropOption = (droppedPoiIds: number[]): PlanOptionDto => ({
  kind: 'DropPlaces',
  startAtUtc: '2026-12-22T01:00:00Z',
  availableMinutes: 540,
  mandatoryPoiIds: [],
  allowShorterVisits: false,
  budgetVnd: null,
  endAtUtc: '2026-12-22T10:00:00Z',
  droppedPoiIds,
});
const feasibility = (options: PlanOptionDto[]): PlanFeasibilityDto => ({
  feasible: false,
  requiredMinutes: 900,
  options,
  blockedPlaces: [],
});

function renderDialog(options: PlanOptionDto[], onDropPois = vi.fn()) {
  render(
    <InfeasibleScheduleDialog
      message="Không đủ thời gian."
      feasibility={feasibility(options)}
      selectedMandatoryPois={[BA_NA, VINWONDERS]}
      tomorrowWindowLabel="08:00 – 17:00"
      isNextDayOfSelected={false}
      onDropPois={onDropPois}
      onScheduleTomorrow={vi.fn()}
      onClose={vi.fn()}
    />,
  );
  return onDropPois;
}

describe('InfeasibleScheduleDialog drop options (QA-05b)', () => {
  afterEach(cleanup);

  it('offers every place the server says can be dropped, each on its own button', () => {
    const onDropPois = renderDialog([dropOption([7]), dropOption([4882])]);

    expect(screen.getByRole('button', { name: /Bỏ Khu du lịch Bà Nà & tạo lại/ })).toBeDefined();
    const second = screen.getByRole('button', { name: /Bỏ VinWonders Nam Hội An & tạo lại/ });
    fireEvent.click(second);

    expect(onDropPois).toHaveBeenCalledTimes(1);
    expect([...onDropPois.mock.calls[0][0]]).toEqual([4882]);
  });

  it('shows an option that drops several places once, however often the server repeats it', () => {
    renderDialog([dropOption([7, 4882]), dropOption([4882, 7])]);

    expect(screen.getAllByRole('button', { name: /Bỏ 2 điểm bị vướng & tạo lại/ })).toHaveLength(1);
  });

  it('keeps one drop button, with its usual test id, when the server offers one option', () => {
    renderDialog([dropOption([7])]);

    expect(screen.getAllByTestId('infeasible-drop-pois-button')).toHaveLength(1);
  });
});
