'use client';

import type { SelectablePoi } from '../services/placeSearchApi';
import {
  TRIPMATE_TIME_ZONE,
  type BlockedPlaceDto,
  type PlanFeasibilityDto,
  type PlanOptionDto,
} from '../types/schedulingTypes';
import { dropPlaceOptionsOf } from '../utils/travelFeasibility';

/** Choosing another day cannot solve these. */
const NOT_ABOUT_THE_DAY = new Set(['ExceedsBudget', 'OutsideRadius', 'Unreachable', 'Inactive']);

function vietnamClock(instant: string): string {
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: TRIPMATE_TIME_ZONE,
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).format(new Date(instant));
}

const VIETNAMESE_WEEKDAYS = ['Chủ nhật', 'Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Thứ 7'];

/** "Thứ 4, Thứ 5, Chủ nhật": Monday first, Sunday last, as Vietnamese calendars read. */
function openDaysLabel(days: readonly number[]): string {
  return [...new Set(days)]
    .sort((a, b) => (a === 0 ? 7 : a) - (b === 0 ? 7 : b))
    .map((day) => VIETNAMESE_WEEKDAYS[day])
    .join(', ');
}

function reasonLabel(item: BlockedPlaceDto): string {
  switch (item.reason) {
    case 'ClosedAtArrival':
      return item.closesAt
        ? `Đóng cửa lúc ${item.closesAt} (không kịp giờ tham quan)`
        : 'Địa điểm đã đóng cửa vào khung giờ dự kiến đến';
    case 'ClosedThatDay':
      return item.openDays && item.openDays.length > 0
        ? `Đóng cửa ngày bạn chọn · Mở cửa: ${openDaysLabel(item.openDays)}`
        : 'Đóng cửa cả ngày bạn đã chọn';
    case 'ExceedsEndTime':
      return 'Không kịp khung giờ kết thúc đã chọn';
    case 'ExceedsBudget':
      return 'Vượt quá ngân sách dự kiến';
    case 'OutsideRadius':
      return 'Nằm ngoài bán kính tìm kiếm đã chọn';
    case 'NoOpeningHours':
      return 'Chưa có thông tin giờ mở cửa cho ngày này';
    case 'Unreachable':
      return 'Không tìm được lộ trình di chuyển phù hợp';
    case 'Inactive':
      return 'Địa điểm hiện tạm ngưng phục vụ';
    default:
      return 'Chưa thể xếp vào khung giờ này';
  }
}

export function InfeasibleScheduleDialog({
  message,
  feasibility,
  selectedMandatoryPois,
  explorationPoiId,
  tomorrowWindowLabel,
  isNextDayOfSelected,
  onDropPois,
  onScheduleTomorrow,
  onStartEarlier,
  onStartLater,
  onRaiseBudget,
  onClose,
}: {
  message: string;
  feasibility: PlanFeasibilityDto | null;
  selectedMandatoryPois: readonly SelectablePoi[];
  explorationPoiId?: number;
  tomorrowWindowLabel: string;
  isNextDayOfSelected: boolean;
  onDropPois: (dropIds: ReadonlySet<number>) => void;
  onScheduleTomorrow: () => void;
  onStartEarlier?: (option: PlanOptionDto) => void;
  /** UC-10 D5: the same window length, started when the chosen places are open. */
  onStartLater?: (option: PlanOptionDto) => void;
  onRaiseBudget?: (budgetVnd: number) => void;
  onClose: () => void;
}) {
  const poiNameById = new Map<number, string>();
  for (const poi of selectedMandatoryPois) poiNameById.set(poi.id, poi.name);
  for (const blocked of feasibility?.blockedPlaces ?? []) {
    if (blocked.poiName) poiNameById.set(blocked.poiId, blocked.poiName);
  }

  const mandatoryIds = new Set(selectedMandatoryPois.map((p) => p.id));
  // Every way the server found to leave places out, each on its own button (QA-05b).
  let dropChoices = dropPlaceOptionsOf(feasibility, [...mandatoryIds]).map((ids) => new Set(ids));
  if (dropChoices.length === 0 && feasibility) {
    const blockedIds = new Set(
      feasibility.blockedPlaces.map((b) => b.poiId).filter((id) => mandatoryIds.has(id)),
    );
    if (blockedIds.size > 0) dropChoices = [blockedIds];
  }
  if (dropChoices.length === 0 && selectedMandatoryPois.length > 0) {
    dropChoices = [new Set([selectedMandatoryPois[selectedMandatoryPois.length - 1].id])];
  }

  const dropTitleOf = (dropIds: ReadonlySet<number>) => {
    const dropNames = [...dropIds]
      .map((id) => poiNameById.get(id))
      .filter((name): name is string => Boolean(name));
    // Nothing is left to plan around, so the traveler picks another area first (QA 2026-12-18, BUG-07).
    const clearsArea =
      explorationPoiId !== undefined &&
      dropIds.has(explorationPoiId) &&
      selectedMandatoryPois.every((poi) => dropIds.has(poi.id));
    return clearsArea
      ? dropIds.size === 1
        ? 'Bỏ điểm này'
        : 'Bỏ các điểm này'
      : dropNames.length === 1
        ? `Bỏ ${dropNames[0]} & tạo lại`
        : `Bỏ ${dropIds.size} điểm bị vướng & tạo lại`;
  };

  const blockedPlaces = feasibility?.blockedPlaces ?? [];
  const earlier = feasibility?.options.find((opt) => opt.kind === 'StartEarlier' && opt.startAtUtc);
  const later = feasibility?.options.find((opt) => opt.kind === 'StartLater' && opt.startAtUtc);
  const raisedBudget = feasibility?.options.find((opt) => opt.kind === 'IncreaseBudget')?.budgetVnd ?? null;
  const anotherDayCannotHelp =
    raisedBudget !== null ||
    (blockedPlaces.length > 0 && blockedPlaces.every((place) => NOT_ABOUT_THE_DAY.has(place.reason)));

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="infeasible-dialog-title"
      data-testid="infeasible-schedule-dialog"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="max-h-[85dvh] w-full max-w-md overflow-y-auto rounded-2xl border border-[#DCE2DD] bg-white p-5 shadow-xl">
        <div className="flex items-start justify-between gap-2.5">
          <div className="flex items-start gap-2.5">
            <span className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-lg bg-[#FDECEF] text-[#E02D4D]">
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                error_outline
              </span>
            </span>
            <div>
              <h2 id="infeasible-dialog-title" className="text-[15.5px] font-bold leading-snug text-[#1C2928]">
                {blockedPlaces.length > 0
                  ? 'Không xếp được lịch với các điểm đã chọn'
                  : 'Không thể tạo lịch trình theo lựa chọn hiện tại'}
              </h2>
              <p className="mt-1 text-xs leading-relaxed text-[#5B6E69]">{message}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng thông báo không xếp được lịch"
            className="rounded-lg px-2 py-1 text-sm font-bold text-[#5B6E69] hover:bg-[#F7F5EF]"
          >
            ✕
          </button>
        </div>

        {blockedPlaces.length > 0 && (
          <div className="mt-3 space-y-2">
            {blockedPlaces.map((blocked) => {
              const isClosed =
                blocked.reason === 'ClosedAtArrival' || blocked.reason === 'ClosedThatDay';
              return (
                <div
                  key={`${blocked.poiId}-${blocked.reason}`}
                  className={`flex overflow-hidden rounded-xl border text-xs ${
                    isClosed
                      ? 'border-[#E02D4D]/25 bg-[#FDF7F8]'
                      : 'border-[#FDE68A] bg-[#FEF9F0]'
                  }`}
                >
                  <span
                    aria-hidden="true"
                    className={`w-1 shrink-0 ${isClosed ? 'bg-[#E02D4D]' : 'bg-[#B45309]'}`}
                  />
                  <div className="min-w-0 px-3 py-2">
                    <p className="font-bold text-[#1C2928]">
                      {poiNameById.get(blocked.poiId) || 'Địa điểm đã chọn'}
                    </p>
                    <p className={`font-semibold ${isClosed ? 'text-[#E02D4D]' : 'text-[#B45309]'}`}>
                      {reasonLabel(blocked)}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        <div className="mt-4 space-y-2">
          {dropChoices.map((dropIds, index) => (
            <button
              key={[...dropIds].join(',')}
              type="button"
              data-testid={index === 0 ? 'infeasible-drop-pois-button' : `infeasible-drop-pois-button-${index}`}
              onClick={() => onDropPois(dropIds)}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#174B4A] px-3.5 py-2.5 text-[13px] font-bold text-white transition hover:bg-[#103B39]"
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                layers_clear
              </span>
              <span>{dropTitleOf(dropIds)}</span>
            </button>
          ))}

          {raisedBudget !== null && onRaiseBudget && (
            <button
              type="button"
              data-testid="infeasible-budget-button"
              onClick={() => onRaiseBudget(raisedBudget)}
              className="flex w-full items-center justify-center gap-2 rounded-xl border border-[#DCE2DD] bg-[#F7F5EF] px-3.5 py-2.5 text-[13px] font-semibold text-[#1C2928] transition hover:border-[#174B4A] hover:bg-[#E8F0EA]"
            >
              Tăng ngân sách lên {raisedBudget.toLocaleString('vi-VN')}đ &amp; tạo lại
            </button>
          )}

          {earlier && onStartEarlier && (
            <button
              type="button"
              data-testid="infeasible-start-earlier-button"
              onClick={() => onStartEarlier(earlier)}
              className="flex w-full items-center justify-center gap-2 rounded-xl border border-[#DCE2DD] bg-[#F7F5EF] px-3.5 py-2.5 text-[13px] font-semibold text-[#1C2928] transition hover:border-[#174B4A] hover:bg-[#E8F0EA]"
            >
              Bắt đầu sớm hơn ({vietnamClock(earlier.startAtUtc)}) &amp; tạo lại
            </button>
          )}

          {later && onStartLater && (
            <button
              type="button"
              data-testid="infeasible-start-later-button"
              onClick={() => onStartLater(later)}
              className="flex w-full items-center justify-center gap-2 rounded-xl border border-[#DCE2DD] bg-[#F7F5EF] px-3.5 py-2.5 text-[13px] font-semibold text-[#1C2928] transition hover:border-[#174B4A] hover:bg-[#E8F0EA]"
            >
              Bắt đầu muộn hơn ({vietnamClock(later.startAtUtc)}) &amp; tạo lại
            </button>
          )}

          {!anotherDayCannotHelp && (
            <button
              type="button"
              data-testid="infeasible-tomorrow-button"
              onClick={onScheduleTomorrow}
              className="flex w-full items-center justify-center gap-2 rounded-xl border border-[#DCE2DD] bg-[#F7F5EF] px-3.5 py-2.5 text-[13px] font-semibold text-[#1C2928] transition hover:border-[#174B4A] hover:bg-[#E8F0EA]"
            >
              <span className="material-symbols-outlined text-[17px] text-[#174B4A]" aria-hidden="true">
                calendar_today
              </span>
              <span>
                {isNextDayOfSelected
                  ? `Tạo lịch cho ngày kế tiếp (${tomorrowWindowLabel})`
                  : `Tạo lịch trình cho ngày mai (${tomorrowWindowLabel})`}
              </span>
            </button>
          )}

          <button
            type="button"
            onClick={onClose}
            className="w-full rounded-xl px-4 py-2 text-xs font-semibold text-[#5B6E69] transition hover:bg-[#F7F5EF] hover:text-[#1C2928]"
          >
            Tự chỉnh sửa trên form
          </button>
        </div>
      </div>
    </div>
  );
}

