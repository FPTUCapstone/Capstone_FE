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

export function maxFavoritesForExplorationOf(state: PlanningPoiSelectionState): number {
  const searchSet = new Set(state.searchOriginIds);
  const searchCount = state.mandatoryPois.filter((poi) => searchSet.has(poi.id)).length;
  return Math.max(0, MAX_MANDATORY_POIS - searchCount);
}

export function remainingSlotsOf(state: PlanningPoiSelectionState): number {
  return Math.max(0, MAX_MANDATORY_POIS - state.mandatoryPois.length);
}

/** Adds one catalog POI from Search without overwriting an existing primary POI. */
export function addSinglePoi(
  state: PlanningPoiSelectionState,
  poi: SelectablePoi,
  fromSearch: boolean,
): PlanningPoiSelectionState {
  if (
    state.mandatoryPois.some((item) => item.id === poi.id) ||
    state.mandatoryPois.length >= MAX_MANDATORY_POIS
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

/** Applies multi-selected favorites from the "Khu vực khám phá" dialog while keeping Search-origin POIs. */
export function applyExplorationFavorites(
  state: PlanningPoiSelectionState,
  pickedFavorites: SelectablePoi[],
): PlanningPoiSelectionState {
  const pickedIds = new Set(pickedFavorites.map((poi) => poi.id));
  const searchSet = new Set(state.searchOriginIds);
  const keptSearch = state.mandatoryPois.filter(
    (poi) => searchSet.has(poi.id) && !pickedIds.has(poi.id),
  );
  const combined = [...pickedFavorites, ...keptSearch].slice(0, MAX_MANDATORY_POIS);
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

/** Appends multi-selected favorites from "Địa điểm muốn ghé", capping at 6 total. */
export function appendMandatoryFavorites(
  state: PlanningPoiSelectionState,
  pickedFavorites: SelectablePoi[],
): PlanningPoiSelectionState {
  const next = [...state.mandatoryPois];
  for (const poi of pickedFavorites) {
    if (next.length >= MAX_MANDATORY_POIS) break;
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
        : state.explorationPoi
      : state.explorationPoi,
    mandatoryPois,
    searchOriginIds,
  };
}
