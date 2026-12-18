import type { PickedPlace } from '../components/PlacePickerDialog';
import type { SelectablePoi } from '../services/placeSearchApi';

export const MAX_MANDATORY_POIS = 6;

export interface PlanningPoiSelectionState {
  explorationPoi: PickedPlace | null;
  mandatoryPois: SelectablePoi[];
  searchOriginIds: number[];
}

export function toPickedPlace(poi: SelectablePoi): PickedPlace {
  return {
    label: poi.name,
    latitude: poi.latitude,
    longitude: poi.longitude,
    poi,
  };
}

export function favoriteOriginPoisOf(state: PlanningPoiSelectionState): SelectablePoi[] {
  const searchSet = new Set(state.searchOriginIds);
  return state.mandatoryPois.filter((poi) => !searchSet.has(poi.id));
}

export function maxFavoritesForExplorationOf(
  state: PlanningPoiSelectionState,
  maxMandatory = MAX_MANDATORY_POIS,
): number {
  const searchSet = new Set(state.searchOriginIds);
  const searchCount = state.mandatoryPois.filter((poi) => searchSet.has(poi.id)).length;
  return Math.max(0, maxMandatory - searchCount);
}

export function remainingSlotsOf(
  state: PlanningPoiSelectionState,
  maxMandatory = MAX_MANDATORY_POIS,
): number {
  return Math.max(0, maxMandatory - state.mandatoryPois.length);
}

/** Adds one catalog POI from Search without overwriting an existing primary POI. */
export function addSinglePoi(
  state: PlanningPoiSelectionState,
  poi: SelectablePoi,
  fromSearch: boolean,
  maxMandatory = MAX_MANDATORY_POIS,
): PlanningPoiSelectionState {
  if (
    state.mandatoryPois.some((item) => item.id === poi.id) ||
    state.mandatoryPois.length >= maxMandatory
  ) {
    return state;
  }
  const searchOriginIds = fromSearch
    ? Array.from(new Set([...state.searchOriginIds, poi.id]))
    : state.searchOriginIds;
  return {
    explorationPoi: state.explorationPoi ?? toPickedPlace(poi),
    mandatoryPois: [...state.mandatoryPois, poi],
    searchOriginIds,
  };
}

/**
 * "Đổi" on "Khu vực khám phá": the new place takes the main place's seat, so the count never changes and it also works
 * when the list is full. A place already in the list only becomes the main one.
 */
export function replacePrimaryPoi(
  state: PlanningPoiSelectionState,
  poi: SelectablePoi,
  maxMandatory = MAX_MANDATORY_POIS,
): PlanningPoiSelectionState {
  const oldId = state.explorationPoi?.poi?.id;
  if (state.mandatoryPois.some((item) => item.id === poi.id)) return promotePrimaryPoi(state, poi);
  if (oldId === undefined || !state.mandatoryPois.some((item) => item.id === oldId)) {
    return addSinglePoi({ ...state, explorationPoi: null }, poi, true, maxMandatory);
  }
  return {
    explorationPoi: toPickedPlace(poi),
    mandatoryPois: state.mandatoryPois.map((item) => (item.id === oldId ? poi : item)),
    searchOriginIds: [...state.searchOriginIds.filter((id) => id !== oldId), poi.id],
  };
}

/** Applies multi-selected favorites from the "Khu vực khám phá" dialog while keeping Search-origin POIs. */
export function applyExplorationFavorites(
  state: PlanningPoiSelectionState,
  pickedFavorites: SelectablePoi[],
  maxMandatory = MAX_MANDATORY_POIS,
): PlanningPoiSelectionState {
  const pickedIds = new Set(pickedFavorites.map((poi) => poi.id));
  const searchSet = new Set(state.searchOriginIds);
  const keptSearch = state.mandatoryPois.filter(
    (poi) => searchSet.has(poi.id) && !pickedIds.has(poi.id),
  );
  const combined = [...pickedFavorites, ...keptSearch].slice(0, maxMandatory);
  const currentPrimaryId = state.explorationPoi?.poi?.id;
  const keptPrimary =
    state.explorationPoi &&
    (currentPrimaryId === undefined || combined.some((poi) => poi.id === currentPrimaryId));

  return {
    explorationPoi: keptPrimary
      ? state.explorationPoi
      : combined.length > 0
        ? toPickedPlace(combined[0])
        : null,
    mandatoryPois: combined,
    searchOriginIds: keptSearch.map((poi) => poi.id),
  };
}

/** Appends multi-selected favorites from "Địa điểm muốn ghé", capping at maxMandatory total. */
export function appendMandatoryFavorites(
  state: PlanningPoiSelectionState,
  pickedFavorites: SelectablePoi[],
  maxMandatory = MAX_MANDATORY_POIS,
): PlanningPoiSelectionState {
  const next = [...state.mandatoryPois];
  for (const poi of pickedFavorites) {
    if (next.length >= maxMandatory) break;
    if (next.some((item) => item.id === poi.id)) continue;
    next.push(poi);
  }
  return {
    explorationPoi: state.explorationPoi ?? (next.length > 0 ? toPickedPlace(next[0]) : null),
    mandatoryPois: next,
    searchOriginIds: state.searchOriginIds,
  };
}

export function promotePrimaryPoi(
  state: PlanningPoiSelectionState,
  poi: SelectablePoi,
): PlanningPoiSelectionState {
  if (!state.mandatoryPois.some((item) => item.id === poi.id)) return state;
  return {
    ...state,
    explorationPoi: toPickedPlace(poi),
  };
}

export function removeMandatoryPoi(
  state: PlanningPoiSelectionState,
  poiId: number,
): PlanningPoiSelectionState {
  const mandatoryPois = state.mandatoryPois.filter((item) => item.id !== poiId);
  const searchOriginIds = state.searchOriginIds.filter((id) => id !== poiId);
  const removedPrimary = state.explorationPoi?.poi?.id === poiId;
  return {
    explorationPoi: removedPrimary
      ? mandatoryPois.length > 0
        ? toPickedPlace(mandatoryPois[0])
        : null
      : state.explorationPoi,
    mandatoryPois,
    searchOriginIds,
  };
}

export function dropMandatoryIds(
  state: PlanningPoiSelectionState,
  idsToDrop: ReadonlySet<number>,
): PlanningPoiSelectionState {
  if (idsToDrop.size === 0) return state;
  const mandatoryPois = state.mandatoryPois.filter((item) => !idsToDrop.has(item.id));
  const searchOriginIds = state.searchOriginIds.filter((id) => !idsToDrop.has(id));
  const removedPrimary = state.explorationPoi?.poi ? idsToDrop.has(state.explorationPoi.poi.id) : false;
  return {
    explorationPoi: removedPrimary
      ? mandatoryPois.length > 0
        ? toPickedPlace(mandatoryPois[0])
        : null
      : state.explorationPoi,
    mandatoryPois,
    searchOriginIds,
  };
}

/**
 * Reduces mandatoryPois to at most `limit` items (e.g. when lowering trip day count),
 * always keeping the current primary exploration POI if it is in the list.
 */
export function trimMandatoryPoisToLimit(
  state: PlanningPoiSelectionState,
  limit: number,
): { state: PlanningPoiSelectionState; removedCount: number } {
  const safeLimit = Math.max(0, Math.floor(limit));
  if (state.mandatoryPois.length <= safeLimit) {
    return { state, removedCount: 0 };
  }
  const primaryId = state.explorationPoi?.poi?.id;
  const primaryPoi =
    primaryId !== undefined ? state.mandatoryPois.find((poi) => poi.id === primaryId) : undefined;

  let kept: SelectablePoi[];
  if (primaryPoi && safeLimit > 0) {
    const others = state.mandatoryPois
      .filter((poi) => poi.id !== primaryPoi.id)
      .slice(0, safeLimit - 1);
    const keptSet = new Set([primaryPoi.id, ...others.map((poi) => poi.id)]);
    kept = state.mandatoryPois.filter((poi) => keptSet.has(poi.id));
  } else {
    kept = state.mandatoryPois.slice(0, safeLimit);
  }

  const keptIds = new Set(kept.map((poi) => poi.id));
  const removedCount = state.mandatoryPois.length - kept.length;
  return {
    removedCount,
    state: {
      explorationPoi: state.explorationPoi,
      mandatoryPois: kept,
      searchOriginIds: state.searchOriginIds.filter((id) => keptIds.has(id)),
    },
  };
}
