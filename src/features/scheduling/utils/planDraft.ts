import { PLAN_DRAFT_STORAGE_KEY } from '@/features/auth/session/authSession';

import type { PickedPlace } from '../components/PlacePickerDialog';
import type { SelectablePoi } from '../services/placeSearchApi';
import type { RestPreference, TransportMode } from '../types/schedulingTypes';

/** What the Traveler typed on the planning form, kept for this browser tab. */
export interface PlanDraft {
  startPoint: PickedPlace | null;
  hotelStartLabel: string | null;
  selectedStayPoiId: number | null;
  explorationPoi: PickedPlace | null;
  endPoi: PickedPlace | null;
  mandatoryPois: SelectablePoi[];
  startDate: string;
  startTime: string;
  endTime?: string;
  durationHours?: string;
  durationMinutes?: string;
  customDurationOpen?: boolean;
  searchRadiusKm: number;
  returnToStart: boolean;
  /** Only set when chosen by hand, so the saved travel preference still applies otherwise. */
  transportMode?: TransportMode;
  restPreference: RestPreference;
  budgetVnd: number | '';
  lunchBreak?: boolean;
  /** UC-10 multi-day optional draft fields (backward-compatible with legacy drafts). */
  dayCount?: number;
  tripTitle?: string;
  lodging?: PickedPlace | null;
  tripDayHours?: Array<{ startTime: string; endTime: string }>;
}

export function loadPlanDraft(userId: string | number): PlanDraft | null {
  try {
    const stored = JSON.parse(sessionStorage.getItem(PLAN_DRAFT_STORAGE_KEY) ?? 'null');
    return stored?.userId === userId ? (stored.draft as PlanDraft) : null;
  } catch {
    return null;
  }
}

export function savePlanDraft(userId: string | number, draft: PlanDraft): void {
  try {
    sessionStorage.setItem(PLAN_DRAFT_STORAGE_KEY, JSON.stringify({ userId, draft }));
  } catch {
    // Storage may be disabled; the form still works without a draft.
  }
}
