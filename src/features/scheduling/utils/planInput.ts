import type { PickedPlace } from '../components/PlacePickerDialog';
import type { SelectablePoi } from '../services/placeSearchApi';
import { shiftTimeByMinutes, TRIPMATE_TIME_ZONE, type RestPreference, type TransportMode } from '../types/schedulingTypes';
import type { PlanDraft } from './planDraft';

interface InputLocation {
  latitude: number;
  longitude: number;
  name: string | null;
  poiId: number | null;
}

/** What the server keeps of one planning request (GET /scheduling-requests/{id}). */
export interface SchedulingRequestInputDto {
  schedulingRequestId: number;
  startAtUtc: string;
  timeZoneId: string;
  availableMinutes: number;
  start: InputLocation;
  exploration: InputLocation;
  endPoi: InputLocation | null;
  returnToStart: boolean;
  transportMode: TransportMode;
  searchRadiusKm: number;
  budgetVnd: number | null;
  restPreference: RestPreference;
  lunchBreak: boolean;
  mandatoryPois: SelectablePoi[];
  unavailablePlaceCount: number;
  trip: {
    title: string | null;
    days: Array<{ startTime: string; endTime: string }>;
    lodging: InputLocation | null;
  } | null;
}

function vietnamDateAndTime(instant: string): { date: string; time: string } {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: TRIPMATE_TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(new Date(instant));
  const part = (type: Intl.DateTimeFormatPartTypes) => parts.find((item) => item.type === type)?.value ?? '';
  return { date: `${part('year')}-${part('month')}-${part('day')}`, time: `${part('hour')}:${part('minute')}` };
}

const asPoi = (place: InputLocation & { poiId: number }): SelectablePoi => ({
  id: place.poiId,
  name: place.name ?? '',
  categoryName: '',
  address: null,
  latitude: place.latitude,
  longitude: place.longitude,
});

function asPlace(place: InputLocation, fallback: string, poi?: SelectablePoi): PickedPlace {
  return {
    label: place.name ?? fallback,
    latitude: place.latitude,
    longitude: place.longitude,
    ...(poi ? { poi } : place.poiId !== null ? { poi: asPoi({ ...place, poiId: place.poiId }) } : {}),
  };
}

/** Turns the saved input of a plan into the draft the planning form starts from (QA 2026-12-19, F07). */
export function draftFromSchedulingInput(input: SchedulingRequestInputDto): PlanDraft {
  const { date, time } = vietnamDateAndTime(input.startAtUtc);
  const { trip } = input;
  const area = input.mandatoryPois.find((poi) => poi.id === input.exploration.poiId);
  return {
    startPoint: {
      label: input.start.name ?? 'Điểm xuất phát đã chọn',
      latitude: input.start.latitude,
      longitude: input.start.longitude,
    },
    hotelStartLabel: null,
    selectedStayPoiId: null,
    explorationPoi: asPlace(input.exploration, 'Khu vực đã chọn', area),
    endPoi: input.endPoi ? asPlace(input.endPoi, 'Điểm kết thúc đã chọn') : null,
    mandatoryPois: input.mandatoryPois,
    startDate: date,
    startTime: time,
    endTime: shiftTimeByMinutes(time, input.availableMinutes) ?? undefined,
    searchRadiusKm: input.searchRadiusKm,
    returnToStart: input.returnToStart,
    transportMode: input.transportMode,
    restPreference: input.restPreference,
    budgetVnd: input.budgetVnd ?? '',
    lunchBreak: input.lunchBreak,
    dayCount: trip?.days.length ?? 1,
    tripTitle: trip?.title ?? '',
    lodging: trip?.lodging
      ? {
          label: trip.lodging.name ?? 'Nơi ở đã chọn',
          latitude: trip.lodging.latitude,
          longitude: trip.lodging.longitude,
          stayPoiId: trip.lodging.poiId ?? undefined,
        }
      : null,
    tripDayHours: trip?.days.map((day) => ({
      startTime: day.startTime.slice(0, 5),
      endTime: day.endTime.slice(0, 5),
    })),
  };
}
