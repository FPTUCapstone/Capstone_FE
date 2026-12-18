import { describe, expect, it } from 'vitest';

import type { SelectablePoi } from '../services/placeSearchApi';
import {
  addSinglePoi,
  appendMandatoryFavorites,
  applyExplorationFavorites,
  dropMandatoryIds,
  maxFavoritesForExplorationOf,
  remainingSlotsOf,
  replacePrimaryPoi,
  toPickedPlace,
  trimMandatoryPoisToLimit,
  type PlanningPoiSelectionState,
} from '../utils/planningPoiSelection';

function poi(id: number): SelectablePoi {
  return {
    id,
    name: `Địa điểm ${id}`,
    categoryName: 'Tham quan',
    address: null,
    latitude: 16.05 + id * 0.001,
    longitude: 108.2 + id * 0.001,
  };
}

describe('planningPoiSelection — multi-day dynamic POI cap', () => {
  it('allows adding more than 6 POIs when maxMandatory is 12..24 and respects the custom cap', () => {
    let state: PlanningPoiSelectionState = {
      explorationPoi: null,
      mandatoryPois: [],
      searchOriginIds: [],
    };
    for (let id = 1; id <= 14; id += 1) {
      state = addSinglePoi(state, poi(id), true, 12);
    }
    expect(state.mandatoryPois).toHaveLength(12);
    expect(remainingSlotsOf(state, 12)).toBe(0);
    expect(remainingSlotsOf(state, 18)).toBe(6);
    expect(maxFavoritesForExplorationOf(state, 18)).toBe(6);
  });

  it('appends and applies favorites up to custom maxMandatory', () => {
    const initial: PlanningPoiSelectionState = {
      explorationPoi: toPickedPlace(poi(1)),
      mandatoryPois: [poi(1)],
      searchOriginIds: [1],
    };
    const batch = Array.from({ length: 15 }, (_, idx) => poi(idx + 2));
    const appended = appendMandatoryFavorites(initial, batch, 12);
    expect(appended.mandatoryPois).toHaveLength(12);

    const applied = applyExplorationFavorites(initial, batch, 12);
    expect(applied.mandatoryPois).toHaveLength(12);
  });

  it('trims mandatoryPois when reducing day count (e.g. 20 -> 12 or 12 -> 6) and preserves primary POI even if last', () => {
    const all20 = Array.from({ length: 20 }, (_, idx) => poi(idx + 1));
    const primary = all20[19]; // #20 is the last item
    const state: PlanningPoiSelectionState = {
      explorationPoi: toPickedPlace(primary),
      mandatoryPois: all20,
      searchOriginIds: [1, 15, 20],
    };

    const trimmedTo12 = trimMandatoryPoisToLimit(state, 12);
    expect(trimmedTo12.removedCount).toBe(8);
    expect(trimmedTo12.state.mandatoryPois).toHaveLength(12);
    expect(trimmedTo12.state.mandatoryPois.some((p) => p.id === 20)).toBe(true);
    expect(trimmedTo12.state.explorationPoi?.poi?.id).toBe(20);
    expect(trimmedTo12.state.searchOriginIds).toEqual([1, 20]);

    const trimmedTo6 = trimMandatoryPoisToLimit(trimmedTo12.state, 6);
    expect(trimmedTo6.removedCount).toBe(6);
    expect(trimmedTo6.state.mandatoryPois).toHaveLength(6);
    expect(trimmedTo6.state.mandatoryPois.some((p) => p.id === 20)).toBe(true);
    expect(trimmedTo6.state.explorationPoi?.poi?.id).toBe(20);
  });

  it('returns the original state untouched when already within the limit', () => {
    const state: PlanningPoiSelectionState = {
      explorationPoi: toPickedPlace(poi(1)),
      mandatoryPois: [poi(1), poi(2)],
      searchOriginIds: [1],
    };
    const result = trimMandatoryPoisToLimit(state, 6);
    expect(result.removedCount).toBe(0);
    expect(result.state).toBe(state);
  });
});

describe('planningPoiSelection — QA 2026-12-18', () => {
  const state = (ids: number[], primary: number): PlanningPoiSelectionState => ({
    explorationPoi: toPickedPlace(poi(primary)),
    mandatoryPois: ids.map(poi),
    searchOriginIds: ids,
  });

  it('"Đổi" puts the new place in the seat of the main one, also at 6/6 (BUG-05)', () => {
    const next = replacePrimaryPoi(state([1, 2, 3, 4, 5, 6], 1), poi(9));
    expect(next.explorationPoi?.poi?.id).toBe(9);
    expect(next.mandatoryPois.map((item) => item.id)).toEqual([9, 2, 3, 4, 5, 6]);
  });

  it('"Đổi" to a listed place makes it the main one without a duplicate (BUG-05)', () => {
    const next = replacePrimaryPoi(state([1, 2], 1), poi(2));
    expect(next.explorationPoi?.poi?.id).toBe(2);
    expect(next.mandatoryPois.map((item) => item.id)).toEqual([1, 2]);
  });

  it('dropping the only place empties the area; otherwise the next place leads (BUG-07)', () => {
    expect(dropMandatoryIds(state([1], 1), new Set([1])).explorationPoi).toBeNull();
    expect(dropMandatoryIds(state([1, 2], 1), new Set([1])).explorationPoi?.poi?.id).toBe(2);
  });
});
