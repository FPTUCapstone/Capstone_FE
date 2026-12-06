'use client';

import { useEffect, useState } from 'react';

import type {
  ApiDeparture,
  ApiItineraryItem,
  ApiPendingChange,
  ApiPendingChangeScheduleItem,
  ApiTourDetail,
} from '@/features/operator/tours/services/operatorTourApi';
import type { TourTransportMode } from '@/features/operator/tours/types/tourLifecycle';

import { focusRing } from './components/ModerationNotices';
import { DraftVersionDecisionPanel } from './DraftVersionDecisionPanel';
import { tourModerationEn } from './resources/en';
import type { ApprovalOutcome } from './services/approvalFeedback';
import { fetchLiveTourForDiff, fetchPendingChangeDetail } from './services/pendingChangeModerationApi';
import { classifyFailure, type ModerationFailure } from './useModerationResource';
import { formatDisplayDateTime, formatVnd } from './utils/format';

const copy = tourModerationEn.draftVersion;

interface DiffState {
  readonly draft: ApiPendingChange;
  readonly liveTour: ApiTourDetail;
}

type LoadState =
  | { readonly status: 'loading' }
  | { readonly status: 'ready'; readonly data: DiffState }
  | { readonly status: 'failed'; readonly failure: ModerationFailure };

interface FieldDiffItem {
  readonly key: string;
  readonly label: string;
  readonly live: string;
  readonly proposed: string;
  readonly changed: boolean;
}

interface ItineraryDiffItem {
  readonly key: string;
  readonly dayNo: number;
  readonly sequenceNo: number;
  readonly live: string;
  readonly proposed: string;
  readonly changed: boolean;
}

/** Loads the draft's proposed values, then the live tour they would replace, for the diff view. */
function useDraftVersionDiff(pendingChangeId: string): { state: LoadState; retry: () => void } {
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState<LoadState>({ status: 'loading' });

  useEffect(() => {
    let cancelled = false;
    const controller = new AbortController();

    (async () => {
      try {
        const draft = await fetchPendingChangeDetail(pendingChangeId, controller.signal);
        const liveTour = await fetchLiveTourForDiff(String(draft.tourId), controller.signal);
        if (!cancelled) setState({ status: 'ready', data: { draft, liveTour } });
      } catch (error) {
        if (cancelled || (error instanceof DOMException && error.name === 'AbortError')) return;
        setState({ status: 'failed', failure: classifyFailure(error) });
      }
    })();

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [pendingChangeId, attempt]);

  return {
    state,
    retry: () => {
      setState({ status: 'loading' });
      setAttempt((value) => value + 1);
    },
  };
}

// Staff's admin tour detail / pending-change payload carries catalogue ids only, not their
// display names — showing the id plainly is more honest than inventing a name lookup this
// screen has no catalogue fetch for.
function categoryDisplay(categoryId: number | null): string {
  return categoryId === null ? copy.noneLabel : `${copy.categoryIdPrefix}${categoryId}`;
}

function policyDisplay(policyTemplateId: number | null): string {
  return policyTemplateId === null ? copy.noneLabel : `${copy.policyIdPrefix}${policyTemplateId}`;
}

function transportModeDisplay(mode: TourTransportMode | string | null | undefined): string {
  if (!mode) return '';
  return copy.transportModes[mode as TourTransportMode] ?? mode;
}

function itineraryKey(item: { dayNo: number; sequenceNo: number }): string {
  return `${item.dayNo}-${item.sequenceNo}`;
}

function byDayAndSequence(
  left: { dayNo: number; sequenceNo: number },
  right: { dayNo: number; sequenceNo: number },
): number {
  return left.dayNo - right.dayNo || left.sequenceNo - right.sequenceNo;
}

function itineraryStopLabel(item: ApiItineraryItem, poiNameById: ReadonlyMap<number, string>): string {
  const poiLabel = item.poiName?.trim() || poiNameById.get(item.poiId) || `${copy.poiIdPrefix}${item.poiId}`;
  const parts = [poiLabel, item.plannedTime ?? copy.noneLabel, `${item.stayDurationMinutes}min`];
  const nextTransport = transportModeDisplay(item.transportModeToNext);
  if (nextTransport) {
    parts.push(`${copy.itineraryTransportLabel}: ${nextTransport}`);
  }
  const notes = item.notes?.trim();
  if (notes) {
    parts.push(`${copy.itineraryNotesLabel}: ${notes}`);
  }
  return parts.join(' · ');
}

function buildFieldDiffs(draft: ApiPendingChange, liveTour: ApiTourDetail): FieldDiffItem[] {
  const raw: Array<{ key: string; label: string; live: string; proposed: string }> = [
    { key: 'title', label: copy.fields.title, live: liveTour.title, proposed: draft.title },
    { key: 'description', label: copy.fields.description, live: liveTour.description, proposed: draft.description },
    { key: 'basePrice', label: copy.fields.basePrice, live: formatVnd(liveTour.basePrice), proposed: formatVnd(draft.basePrice) },
    { key: 'durationDays', label: copy.fields.durationDays, live: String(liveTour.durationDays), proposed: String(draft.durationDays) },
    { key: 'category', label: copy.fields.category, live: categoryDisplay(liveTour.categoryId), proposed: categoryDisplay(draft.categoryId) },
    {
      key: 'cancellationPolicy',
      label: copy.fields.cancellationPolicy,
      live: policyDisplay(liveTour.cancellationPolicyTemplateId),
      proposed: policyDisplay(draft.cancellationPolicyTemplateId),
    },
    {
      key: 'transportMode',
      label: copy.fields.transportMode,
      live: transportModeDisplay(liveTour.transportMode),
      proposed: transportModeDisplay(draft.transportMode),
    },
    { key: 'inclusions', label: copy.fields.inclusions, live: liveTour.inclusions ?? '', proposed: draft.inclusions ?? '' },
    { key: 'exclusions', label: copy.fields.exclusions, live: liveTour.exclusions ?? '', proposed: draft.exclusions ?? '' },
    { key: 'highlights', label: copy.fields.highlights, live: liveTour.highlights ?? '', proposed: draft.highlights ?? '' },
    {
      key: 'travellerRequirements',
      label: copy.fields.travellerRequirements,
      live: liveTour.travellerRequirements ?? '',
      proposed: draft.travellerRequirements ?? '',
    },
    {
      key: 'destinations',
      label: copy.fields.destinations,
      live: liveTour.destinations.map((d) => d.name).join(', '),
      proposed: draft.destinationSummary,
    },
  ];

  return raw.map((row) => ({ ...row, changed: row.live !== row.proposed }));
}

function buildItineraryDiffs(draft: ApiPendingChange, liveTour: ApiTourDetail): ItineraryDiffItem[] {
  const poiNameById = new Map<number, string>();
  for (const item of [...liveTour.itineraryItems, ...draft.itineraryItems]) {
    const trimmed = item.poiName?.trim();
    if (trimmed && !poiNameById.has(item.poiId)) {
      poiNameById.set(item.poiId, trimmed);
    }
  }

  const liveByKey = new Map(liveTour.itineraryItems.map((item) => [itineraryKey(item), item]));
  const draftKeys = new Set(draft.itineraryItems.map(itineraryKey));

  return [
    ...draft.itineraryItems.map((item) => {
      const key = itineraryKey(item);
      const live = liveByKey.get(key);
      const liveText = live ? itineraryStopLabel(live, poiNameById) : copy.newItineraryStopLabel;
      const proposedText = itineraryStopLabel(item, poiNameById);
      return {
        key,
        dayNo: item.dayNo,
        sequenceNo: item.sequenceNo,
        live: liveText,
        proposed: proposedText,
        changed: liveText !== proposedText,
      };
    }),
    ...liveTour.itineraryItems
      .filter((item) => !draftKeys.has(itineraryKey(item)))
      .map((item) => {
        const liveText = itineraryStopLabel(item, poiNameById);
        return {
          key: itineraryKey(item),
          dayNo: item.dayNo,
          sequenceNo: item.sequenceNo,
          live: liveText,
          proposed: copy.removedItineraryStopLabel,
          changed: true,
        };
      }),
  ].sort(byDayAndSequence);
}

function matchedLiveScheduleIds(draft: ApiPendingChange): Set<number> {
  const ids = new Set<number>();
  for (const schedule of draft.schedules) {
    if (schedule.scheduleId !== null) ids.add(schedule.scheduleId);
  }
  return ids;
}

function normalizeOptionalText(value: string | null | undefined): string | null {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
}

function formatNullableVnd(value: number | null | undefined): string {
  return value !== null && value !== undefined ? formatVnd(value) : copy.notSetLabel;
}

function formatNullableDateTime(value: string | null | undefined): string {
  return value ? formatDisplayDateTime(value) : copy.notSetLabel;
}

function formatNullableText(value: string | null | undefined): string {
  return normalizeOptionalText(value) ?? copy.notSetLabel;
}

function scheduleChangeFlags(live: ApiDeparture, schedule: ApiPendingChangeScheduleItem) {
  const timeChanged = live.startAtUtc !== schedule.startAtUtc || live.endAtUtc !== schedule.endAtUtc;
  const capacityChanged = live.totalCapacity !== schedule.totalCapacity;
  const minCapacityChanged = live.minimumCapacity !== schedule.minimumCapacity;
  const adultPriceChanged = (live.adultPrice ?? null) !== (schedule.adultPrice ?? null);
  const childPriceChanged = (live.childPrice ?? null) !== (schedule.childPrice ?? null);
  const infantPriceChanged = (live.infantPrice ?? null) !== (schedule.infantPrice ?? null);
  const meetingPointChanged = normalizeOptionalText(live.meetingPoint) !== normalizeOptionalText(schedule.meetingPoint);
  const deadlineChanged = (live.registrationDeadlineAtUtc ?? null) !== (schedule.registrationDeadlineAtUtc ?? null);
  return {
    timeChanged,
    capacityChanged,
    minCapacityChanged,
    adultPriceChanged,
    childPriceChanged,
    infantPriceChanged,
    meetingPointChanged,
    deadlineChanged,
    changed:
      timeChanged ||
      capacityChanged ||
      minCapacityChanged ||
      adultPriceChanged ||
      childPriceChanged ||
      infantPriceChanged ||
      meetingPointChanged ||
      deadlineChanged,
  };
}

function countScheduleChanges(draft: ApiPendingChange, liveTour: ApiTourDetail): { changed: number; omitted: number } {
  const liveById = new Map(liveTour.departures.map((departure) => [departure.id, departure]));
  const matchedIds = matchedLiveScheduleIds(draft);
  let changed = 0;

  for (const schedule of draft.schedules) {
    const live = schedule.scheduleId !== null ? liveById.get(schedule.scheduleId) : undefined;
    if (!live) {
      changed += 1;
      continue;
    }
    if (scheduleChangeFlags(live, schedule).changed) {
      changed += 1;
    }
  }

  const omitted = liveTour.departures.filter((departure) => !matchedIds.has(departure.id)).length;
  return { changed: changed + omitted, omitted };
}

function displayOrPlaceholder(value: string): string {
  return value.trim().length > 0 ? value : copy.notSetLabel;
}

function DiffRow({ label, live, proposed, changed }: { label: string; live: string; proposed: string; changed: boolean }) {
  const liveDisplay = displayOrPlaceholder(live);
  const proposedDisplay = displayOrPlaceholder(proposed);
  const isEmpty = !changed && live.trim().length === 0 && proposed.trim().length === 0;

  return (
    <div
      className={`grid grid-cols-1 gap-2 rounded-xl border px-4 py-3 sm:grid-cols-[minmax(0,11rem)_minmax(0,1fr)_minmax(0,1fr)] sm:gap-4 ${
        changed
          ? 'border-amber-200 border-l-4 border-l-amber-500 bg-amber-50/70'
          : 'border-[#ECEFE9] bg-[#FAF9F5]'
      }`}
    >
      <div className="flex flex-wrap items-start gap-2 sm:flex-col sm:gap-1">
        <p className="text-xs font-bold uppercase tracking-wider text-[#5B6E69]">{label}</p>
        {changed ? (
          <span className="inline-flex items-center rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-amber-800">
            {copy.changedBadge}
          </span>
        ) : null}
      </div>
      <p
        className={`break-words text-sm leading-relaxed ${
          changed
            ? 'text-[#5B6E69] line-through'
            : isEmpty
              ? 'text-[#94A39E]'
              : 'text-[#1C2928]'
        }`}
      >
        {liveDisplay}
      </p>
      <p
        className={`break-words text-sm leading-relaxed ${
          changed
            ? 'font-semibold text-[#174B4A]'
            : isEmpty
              ? 'text-[#94A39E]'
              : 'font-medium text-[#1C2928]'
        }`}
      >
        {proposedDisplay}
      </p>
    </div>
  );
}

function ItineraryDiff({ rows }: { rows: ItineraryDiffItem[] }) {
  if (rows.length === 0) {
    return (
      <div className="flex items-center gap-3 rounded-xl border border-dashed border-[#DCE2DD] bg-[#FAF9F5] px-4 py-5 text-sm text-[#5B6E69]">
        <span className="material-symbols-outlined text-[#5B6E69]" aria-hidden="true">
          route
        </span>
        <span>{copy.noItinerary}</span>
      </div>
    );
  }

  return (
    <div>
      <div className="mb-2 hidden rounded-xl border border-[#DCE2DD] bg-[#F7F5EF] px-4 py-2 sm:grid sm:grid-cols-[minmax(0,11rem)_minmax(0,1fr)_minmax(0,1fr)] sm:gap-4">
        <span className="text-xs font-bold uppercase tracking-wider text-[#5B6E69]">{copy.fieldColumnLabel}</span>
        <span className="text-xs font-bold uppercase tracking-wider text-[#5B6E69]">{copy.liveColumnLabel}</span>
        <span className="text-xs font-bold uppercase tracking-wider text-[#5B6E69]">{copy.proposedColumnLabel}</span>
      </div>
      <div className="space-y-2">
        {rows.map((row) => (
          <DiffRow
            key={row.key}
            label={copy.dayLabel(row.dayNo)}
            live={row.live}
            proposed={row.proposed}
            changed={row.changed}
          />
        ))}
      </div>
    </div>
  );
}

function ScheduleFieldDiff({
  label,
  live,
  proposed,
  changed,
}: {
  label: string;
  live: string;
  proposed: string;
  changed: boolean;
}) {
  return (
    <span>
      {label}:{' '}
      {changed ? (
        <>
          <span className="line-through">{live}</span> →{' '}
          <strong className="text-[#174B4A]">{proposed}</strong>
        </>
      ) : (
        <strong className="text-[#1C2928]">{proposed}</strong>
      )}
    </span>
  );
}

function ScheduleDiff({ draft, liveTour }: { draft: ApiPendingChange; liveTour: ApiTourDetail }) {
  const liveById = new Map(liveTour.departures.map((departure) => [departure.id, departure]));
  const matchedLiveIds = matchedLiveScheduleIds(draft);
  const omittedDepartures = liveTour.departures.filter((departure) => !matchedLiveIds.has(departure.id));

  if (draft.schedules.length === 0 && omittedDepartures.length === 0) {
    return (
      <div className="flex items-center gap-3 rounded-xl border border-dashed border-[#DCE2DD] bg-[#FAF9F5] px-4 py-5 text-sm text-[#5B6E69]">
        <span className="material-symbols-outlined text-[#5B6E69]" aria-hidden="true">
          calendar_month
        </span>
        <span>{copy.noSchedules}</span>
      </div>
    );
  }

  return (
    <div className="space-y-2.5">
      {draft.schedules.map((schedule, index) => {
        const live = schedule.scheduleId !== null ? liveById.get(schedule.scheduleId) : undefined;
        const key = schedule.scheduleId ?? `new-${index}`;
        if (!live) {
          return (
            <div key={key} className="rounded-xl border border-dashed border-[#174B4A] bg-[#174B4A]/5 p-4 text-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-bold text-[#174B4A]">{copy.newScheduleLabel}</p>
                <span className="rounded-full bg-[#174B4A]/10 px-2.5 py-0.5 text-[11px] font-bold text-[#174B4A]">
                  {copy.capacityLabel}: {schedule.totalCapacity}
                </span>
              </div>
              <p className="mt-1.5 font-mono text-xs text-[#1C2928]">
                {formatDisplayDateTime(schedule.startAtUtc)} → {formatDisplayDateTime(schedule.endAtUtc)}
              </p>
              <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#5B6E69]">
                <span>
                  {copy.minCapacityLabel}: <strong className="text-[#1C2928]">{schedule.minimumCapacity}</strong>
                </span>
                <span>
                  {tourModerationEn.detailLive.adultPrice}:{' '}
                  <strong className="text-[#1C2928]">{formatNullableVnd(schedule.adultPrice)}</strong>
                </span>
                <span>
                  {tourModerationEn.detailLive.childPrice}:{' '}
                  <strong className="text-[#1C2928]">{formatNullableVnd(schedule.childPrice)}</strong>
                </span>
                <span>
                  {tourModerationEn.detailLive.infantPrice}:{' '}
                  <strong className="text-[#1C2928]">{formatNullableVnd(schedule.infantPrice)}</strong>
                </span>
                <span>
                  {tourModerationEn.detailLive.meetingPoint}:{' '}
                  <strong className="text-[#1C2928]">{formatNullableText(schedule.meetingPoint)}</strong>
                </span>
                <span>
                  {copy.registrationDeadlineLabel}:{' '}
                  <strong className="text-[#1C2928]">{formatNullableDateTime(schedule.registrationDeadlineAtUtc)}</strong>
                </span>
              </div>
            </div>
          );
        }

        const flags = scheduleChangeFlags(live, schedule);

        return (
          <div
            key={key}
            className={`rounded-xl border p-4 text-sm ${
              flags.changed
                ? 'border-amber-200 border-l-4 border-l-amber-500 bg-amber-50/70'
                : 'border-[#ECEFE9] bg-[#FAF9F5]'
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="font-mono text-xs font-bold text-[#1C2928]">
                {flags.timeChanged ? (
                  <>
                    <span className="font-normal text-[#5B6E69] line-through">
                      {formatDisplayDateTime(live.startAtUtc)} → {formatDisplayDateTime(live.endAtUtc)}
                    </span>
                    <span className="mx-2 text-[#5B6E69]">→</span>
                    <span className="text-[#174B4A]">
                      {formatDisplayDateTime(schedule.startAtUtc)} → {formatDisplayDateTime(schedule.endAtUtc)}
                    </span>
                  </>
                ) : (
                  <>
                    {formatDisplayDateTime(live.startAtUtc)} → {formatDisplayDateTime(live.endAtUtc)}
                  </>
                )}
              </p>
              <span
                className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                  flags.changed ? 'bg-amber-100 text-amber-800' : 'bg-[#E7ECE8] text-[#5B6E69]'
                }`}
              >
                {flags.changed ? copy.modifiedScheduleLabel : copy.unchangedScheduleLabel}
              </span>
            </div>
            <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#5B6E69]">
              <ScheduleFieldDiff
                label={copy.capacityLabel}
                live={String(live.totalCapacity)}
                proposed={String(schedule.totalCapacity)}
                changed={flags.capacityChanged}
              />
              <span>
                {copy.reservedLabel}: <strong className="text-[#1C2928]">{live.reservedCapacity}</strong>
              </span>
              <ScheduleFieldDiff
                label={copy.minCapacityLabel}
                live={String(live.minimumCapacity)}
                proposed={String(schedule.minimumCapacity)}
                changed={flags.minCapacityChanged}
              />
              <ScheduleFieldDiff
                label={tourModerationEn.detailLive.adultPrice}
                live={formatNullableVnd(live.adultPrice)}
                proposed={formatNullableVnd(schedule.adultPrice)}
                changed={flags.adultPriceChanged}
              />
              <ScheduleFieldDiff
                label={tourModerationEn.detailLive.childPrice}
                live={formatNullableVnd(live.childPrice)}
                proposed={formatNullableVnd(schedule.childPrice)}
                changed={flags.childPriceChanged}
              />
              <ScheduleFieldDiff
                label={tourModerationEn.detailLive.infantPrice}
                live={formatNullableVnd(live.infantPrice)}
                proposed={formatNullableVnd(schedule.infantPrice)}
                changed={flags.infantPriceChanged}
              />
              <ScheduleFieldDiff
                label={tourModerationEn.detailLive.meetingPoint}
                live={formatNullableText(live.meetingPoint)}
                proposed={formatNullableText(schedule.meetingPoint)}
                changed={flags.meetingPointChanged}
              />
              <ScheduleFieldDiff
                label={copy.registrationDeadlineLabel}
                live={formatNullableDateTime(live.registrationDeadlineAtUtc)}
                proposed={formatNullableDateTime(schedule.registrationDeadlineAtUtc)}
                changed={flags.deadlineChanged}
              />
            </div>
          </div>
        );
      })}
      {omittedDepartures.map((departure) => (
        <div
          key={departure.id}
          role="alert"
          className="rounded-xl border border-rose-300 border-l-4 border-l-rose-500 bg-rose-50 p-4 text-sm text-rose-900"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="font-semibold">{copy.scheduleInconsistencyWarning}</p>
            <span className="rounded-full bg-rose-100 px-2.5 py-0.5 text-[11px] font-bold text-rose-800">
              {copy.omittedScheduleLabel}
            </span>
          </div>
          <p className="mt-1.5 font-mono text-xs text-rose-800">
            #{departure.id} · {formatDisplayDateTime(departure.startAtUtc)} → {formatDisplayDateTime(departure.endAtUtc)} ·{' '}
            {copy.reservedLabel}: {departure.reservedCapacity}/{departure.totalCapacity}
          </p>
        </div>
      ))}
    </div>
  );
}

function FailureView({ failure, onRetry }: { failure: ModerationFailure; onRetry: () => void }) {
  const live = tourModerationEn.live;
  const forbidden = failure === 'forbidden';
  const notFound = failure === 'notFound';
  return (
    <section role={notFound ? 'status' : 'alert'} className="rounded-2xl border border-[#DCE2DD] bg-white p-6 text-center shadow-xs sm:p-8">
      <h2 className="text-lg font-bold text-[#1C2928]">
        {notFound ? copy.notFoundTitle : forbidden ? live.forbiddenTitle : live.unavailableTitle}
      </h2>
      <p className="mx-auto mt-2 max-w-xl text-sm text-[#5B6E69]">
        {notFound ? copy.notFoundBody : forbidden ? live.forbiddenBody : live.unavailableDetailBody}
      </p>
      {!forbidden && !notFound ? (
        <button
          type="button"
          onClick={onRetry}
          className={`mt-4 min-h-11 rounded-xl bg-[#174B4A] px-5 text-sm font-bold text-white hover:bg-[#103B39] ${focusRing}`}
        >
          {live.retry}
        </button>
      ) : null}
    </section>
  );
}

function SummaryMetric({ label, value, highlight }: { label: string; value: string; highlight?: boolean }) {
  return (
    <div
      className={`rounded-xl border px-3.5 py-2.5 ${
        highlight ? 'border-amber-200 bg-amber-50/80' : 'border-[#DCE2DD] bg-white'
      }`}
    >
      <dt className="text-[11px] font-bold uppercase tracking-wider text-[#5B6E69]">{label}</dt>
      <dd className={`mt-0.5 text-sm font-extrabold ${highlight ? 'text-amber-900' : 'text-[#1C2928]'}`}>{value}</dd>
    </div>
  );
}

function ReviewSummaryCard({
  fieldChanges,
  itineraryChanges,
  scheduleChanges,
  omittedSchedules,
  totalChanges,
}: {
  fieldChanges: number;
  itineraryChanges: number;
  scheduleChanges: number;
  omittedSchedules: number;
  totalChanges: number;
}) {
  const sections = [
    { href: '#diff-section', icon: 'difference', label: copy.summary.fieldsChangedLabel, count: fieldChanges },
    { href: '#itinerary-section', icon: 'route', label: copy.summary.itineraryChangedLabel, count: itineraryChanges },
    { href: '#schedules-section', icon: 'calendar_month', label: copy.summary.schedulesChangedLabel, count: scheduleChanges },
  ];

  return (
    <section aria-labelledby="review-summary-title" className="rounded-2xl border border-[#DCE2DD] bg-white p-5 shadow-xs">
      <div className="mb-3 flex items-center justify-between gap-2">
        <h2 id="review-summary-title" className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#5B6E69]">
          <span className="material-symbols-outlined text-base text-[#174B4A]" aria-hidden="true">
            fact_check
          </span>
          {copy.summary.title}
        </h2>
        <span
          className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
            totalChanges > 0 ? 'bg-amber-100 text-amber-800' : 'bg-[#E7ECE8] text-[#5B6E69]'
          }`}
        >
          {copy.summary.sectionCount(totalChanges)}
        </span>
      </div>

      <nav aria-label={copy.summary.title} className="space-y-1.5">
        {sections.map((section) => (
          <a
            key={section.href}
            href={section.href}
            className={`flex items-center justify-between rounded-xl border border-[#ECEFE9] bg-[#FAF9F5] px-3 py-2 text-xs transition-colors hover:border-[#174B4A]/40 hover:bg-[#F1F5F2] ${focusRing}`}
          >
            <span className="flex items-center gap-2 font-semibold text-[#1C2928]">
              <span className="material-symbols-outlined text-sm text-[#174B4A]" aria-hidden="true">
                {section.icon}
              </span>
              {section.label}
            </span>
            <span
              className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${
                section.count > 0 ? 'bg-amber-100 text-amber-800' : 'text-[#5B6E69]'
              }`}
            >
              {copy.summary.sectionCount(section.count)}
            </span>
          </a>
        ))}
      </nav>

      {totalChanges === 0 ? (
        <p className="mt-3 rounded-xl border border-[#DCE2DD] bg-[#F7F5EF] p-3 text-xs text-[#5B6E69]">
          {copy.summary.noChangesNotice}
        </p>
      ) : null}

      {omittedSchedules > 0 ? (
        <p className="mt-3 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs font-semibold text-rose-900">
          {copy.summary.omittedSchedulesNotice(omittedSchedules)}
        </p>
      ) : null}
    </section>
  );
}

function formatDestinationList(liveTour: ApiTourDetail, draft: ApiPendingChange): string {
  if (liveTour.destinations.length > 0) {
    return liveTour.destinations.map((destination) => destination.name).join(', ');
  }
  return draft.destinationSummary;
}

function TourContextCard({ draft, liveTour }: { draft: ApiPendingChange; liveTour: ApiTourDetail }) {
  const destinations = formatDestinationList(liveTour, draft) || copy.notSetLabel;
  const items: readonly { label: string; value: string }[] = [
    { label: copy.context.draftIdLabel, value: `#${draft.id}` },
    { label: copy.context.tourIdLabel, value: `#${liveTour.id}` },
    {
      label: copy.context.liveStatusLabel,
      value: liveTour.versionNo ? `${liveTour.status} · v${liveTour.versionNo}` : liveTour.status,
    },
    {
      label: copy.context.submittedLabel,
      value: draft.submittedAtUtc ? formatDisplayDateTime(draft.submittedAtUtc) : copy.notSetLabel,
    },
    {
      label: copy.context.updatedLabel,
      value: draft.updatedAtUtc ? formatDisplayDateTime(draft.updatedAtUtc) : copy.notSetLabel,
    },
    { label: copy.context.timeZoneLabel, value: draft.timeZoneId || liveTour.timeZoneId || copy.notSetLabel },
    {
      label: copy.context.mediaLabel,
      value: copy.context.mediaValue(liveTour.mediaCount, liveTour.hasPrimaryImage),
    },
    { label: copy.context.destinationsLabel, value: destinations },
  ];

  return (
    <section aria-labelledby="tour-context-title" className="rounded-2xl border border-[#DCE2DD] bg-white p-5 shadow-xs">
      <h2 id="tour-context-title" className="mb-3 flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#5B6E69]">
        <span className="material-symbols-outlined text-base text-[#174B4A]" aria-hidden="true">
          info
        </span>
        {copy.context.title}
      </h2>
      <dl className="divide-y divide-[#ECEFE9] text-xs">
        {items.map((item) => (
          <div key={item.label} className="flex items-start justify-between gap-3 py-2 first:pt-0 last:pb-0">
            <dt className="shrink-0 font-semibold text-[#5B6E69]">{item.label}</dt>
            <dd className="text-right font-medium text-[#1C2928]">{item.value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

/** TM-82 §5.4: Staff's review of a draft version — full field-by-field diff, no 5-criterion checklist (spec §4). */
export function DraftVersionReview({
  pendingChangeId,
  onDecision,
}: {
  pendingChangeId: string;
  onDecision: (outcome: ApprovalOutcome) => void;
}) {
  const { state, retry } = useDraftVersionDiff(pendingChangeId);
  const [changedOnly, setChangedOnly] = useState(false);

  if (state.status === 'loading') {
    return (
      <section role="status" className="rounded-2xl border border-[#DCE2DD] bg-white p-8 text-center text-sm font-semibold text-[#5B6E69] shadow-xs">
        {copy.loading}
      </section>
    );
  }
  if (state.status === 'failed') {
    return <FailureView failure={state.failure} onRetry={retry} />;
  }

  const { draft, liveTour } = state.data;
  const fieldRows = buildFieldDiffs(draft, liveTour);
  const changedFieldRows = fieldRows.filter((row) => row.changed);
  const visibleFieldRows = changedOnly ? changedFieldRows : fieldRows;
  const itineraryRows = buildItineraryDiffs(draft, liveTour);
  const itineraryChanges = itineraryRows.filter((row) => row.changed).length;
  const { changed: scheduleChanges, omitted: omittedSchedules } = countScheduleChanges(draft, liveTour);
  const totalChanges = changedFieldRows.length + itineraryChanges + scheduleChanges;
  const destinations = formatDestinationList(liveTour, draft);

  return (
    <div className="space-y-6">
      <header className="border-b border-[#DCE2DD] pb-6">
        <div className="flex flex-wrap items-center gap-2">
          <p className="text-xs font-bold uppercase tracking-wider text-[#174B4A]">{copy.eyebrow}</p>
          <span className="rounded-full border border-[#DCE2DD] bg-white px-2.5 py-0.5 font-mono text-[11px] font-bold text-[#5B6E69]">
            #{draft.id}
          </span>
          <span className="rounded-full bg-[#174B4A]/10 px-2.5 py-0.5 text-[11px] font-bold text-[#174B4A]">
            {copy.context.tourBadge(liveTour.id, liveTour.versionNo)}
          </span>
        </div>
        <h1 className="mt-2 text-2xl font-extrabold tracking-tight text-[#1C2928] md:text-3xl">{liveTour.title}</h1>
        <p className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-[#5B6E69]">
          {destinations ? (
            <span>
              <span className="font-semibold">{tourModerationEn.detail.locationLabel}: </span>
              {destinations}
            </span>
          ) : null}
          {destinations && draft.submittedAtUtc ? <span aria-hidden="true">·</span> : null}
          {draft.submittedAtUtc ? (
            <span>{tourModerationEn.detail.submittedOn(formatDisplayDateTime(draft.submittedAtUtc))}</span>
          ) : null}
        </p>

        <dl className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <SummaryMetric
            label={copy.summary.totalChangesLabel}
            value={copy.summary.sectionCount(totalChanges)}
            highlight={totalChanges > 0}
          />
          <SummaryMetric
            label={copy.summary.fieldsChangedLabel}
            value={`${changedFieldRows.length} / ${fieldRows.length}`}
            highlight={changedFieldRows.length > 0}
          />
          <SummaryMetric
            label={copy.summary.itineraryChangedLabel}
            value={copy.summary.sectionCount(itineraryChanges)}
            highlight={itineraryChanges > 0}
          />
          <SummaryMetric
            label={copy.summary.schedulesChangedLabel}
            value={copy.summary.sectionCount(scheduleChanges)}
            highlight={scheduleChanges > 0}
          />
        </dl>
      </header>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start">
        <div className="space-y-6 lg:col-span-8">
          <section id="diff-section" aria-labelledby="diff-title" className="rounded-2xl border border-[#DCE2DD] bg-white p-6 shadow-xs">
            <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 id="diff-title" className="text-base font-bold text-[#1C2928]">
                  {copy.diffTitle}
                </h2>
                <p className="mt-0.5 text-xs text-[#5B6E69]">{copy.diffHint}</p>
              </div>
              <div role="group" aria-label={copy.diffTitle} className="inline-flex rounded-xl border border-[#DCE2DD] bg-[#F7F5EF] p-1">
                <button
                  type="button"
                  onClick={() => setChangedOnly(false)}
                  aria-pressed={!changedOnly}
                  className={`rounded-lg px-3 py-1.5 text-xs font-bold transition-colors ${
                    !changedOnly ? 'bg-white text-[#174B4A] shadow-xs' : 'text-[#5B6E69] hover:text-[#1C2928]'
                  } ${focusRing}`}
                >
                  {copy.filterAll(fieldRows.length)}
                </button>
                <button
                  type="button"
                  onClick={() => setChangedOnly(true)}
                  aria-pressed={changedOnly}
                  className={`rounded-lg px-3 py-1.5 text-xs font-bold transition-colors ${
                    changedOnly ? 'bg-white text-[#174B4A] shadow-xs' : 'text-[#5B6E69] hover:text-[#1C2928]'
                  } ${focusRing}`}
                >
                  {copy.filterChangedOnly(changedFieldRows.length)}
                </button>
              </div>
            </div>

            {visibleFieldRows.length === 0 ? (
              <p className="rounded-xl border border-dashed border-[#DCE2DD] bg-[#FAF9F5] p-4 text-center text-sm text-[#5B6E69]">
                {copy.noChangedFields}
              </p>
            ) : (
              <>
                <div className="mb-2 hidden rounded-xl border border-[#DCE2DD] bg-[#F7F5EF] px-4 py-2 sm:grid sm:grid-cols-[minmax(0,11rem)_minmax(0,1fr)_minmax(0,1fr)] sm:gap-4">
                  <span className="text-xs font-bold uppercase tracking-wider text-[#5B6E69]">{copy.fieldColumnLabel}</span>
                  <span className="text-xs font-bold uppercase tracking-wider text-[#5B6E69]">{copy.liveColumnLabel}</span>
                  <span className="text-xs font-bold uppercase tracking-wider text-[#5B6E69]">{copy.proposedColumnLabel}</span>
                </div>
                <div className="space-y-2">
                  {visibleFieldRows.map((row) => (
                    <DiffRow
                      key={row.key}
                      label={row.label}
                      live={row.live}
                      proposed={row.proposed}
                      changed={row.changed}
                    />
                  ))}
                </div>
              </>
            )}
          </section>

          <section id="itinerary-section" aria-labelledby="itinerary-diff-title" className="rounded-2xl border border-[#DCE2DD] bg-white p-6 shadow-xs">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 id="itinerary-diff-title" className="flex items-center gap-2 text-base font-bold text-[#1C2928]">
                  <span className="material-symbols-outlined text-[#174B4A]" aria-hidden="true">
                    route
                  </span>
                  {copy.itineraryTitle}
                </h2>
                <p className="mt-0.5 text-xs text-[#5B6E69]">{copy.itineraryHint}</p>
              </div>
              <span
                className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                  itineraryChanges > 0 ? 'bg-amber-100 text-amber-800' : 'bg-[#E7ECE8] text-[#5B6E69]'
                }`}
              >
                {copy.summary.sectionCount(itineraryChanges)}
              </span>
            </div>
            <ItineraryDiff rows={itineraryRows} />
          </section>

          <section id="schedules-section" aria-labelledby="schedule-diff-title" className="rounded-2xl border border-[#DCE2DD] bg-white p-6 shadow-xs">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 id="schedule-diff-title" className="flex items-center gap-2 text-base font-bold text-[#1C2928]">
                  <span className="material-symbols-outlined text-[#174B4A]" aria-hidden="true">
                    calendar_month
                  </span>
                  {copy.schedulesTitle}
                </h2>
                <p className="mt-0.5 text-xs text-[#5B6E69]">{copy.schedulesHint}</p>
              </div>
              <span
                className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                  scheduleChanges > 0 ? 'bg-amber-100 text-amber-800' : 'bg-[#E7ECE8] text-[#5B6E69]'
                }`}
              >
                {copy.summary.sectionCount(scheduleChanges)}
              </span>
            </div>
            <ScheduleDiff draft={draft} liveTour={liveTour} />
          </section>
        </div>

        <aside className="space-y-5 lg:sticky lg:top-6 lg:col-span-4">
          <DraftVersionDecisionPanel pendingChangeId={pendingChangeId} onDecision={onDecision} />
          <ReviewSummaryCard
            fieldChanges={changedFieldRows.length}
            itineraryChanges={itineraryChanges}
            scheduleChanges={scheduleChanges}
            omittedSchedules={omittedSchedules}
            totalChanges={totalChanges}
          />
          <TourContextCard draft={draft} liveTour={liveTour} />
        </aside>
      </div>
    </div>
  );
}
