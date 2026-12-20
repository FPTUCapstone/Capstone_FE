'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { ActionButton } from '@/components/ui/ActionButton';
import { FeedbackAlert } from '@/components/ui/FeedbackAlert';
import { markTourRecommendationsStale } from '@/features/public/tours/utils/recommendationSync';
import { ROUTES } from '@/lib/routes';

import {
  foldVietnamese,
  groupInterestOptions,
  matchesInterestQuery,
  type InterestGroupId,
} from './resources/interestGroups';
import {
  foodLabels,
  interestLabel,
  optionLabel,
  paceDescriptions,
  paceLabels,
  riskDescriptions,
  riskLabels,
  transportLabels,
  TRAVEL_PREFERENCE_PRESETS,
  type TravelPreferencePreset,
} from './resources/labels';
import { preferenceErrorText, preferenceMessages } from './resources/messages';
import { updateTravelPreferences, type PreferencesFailureKind } from './travelPreferencesApi';
import {
  EMPTY_PREFERENCES,
  FOOD_NO_RESTRICTION,
  MAX_INTERESTS,
  PREFERENCE_ERROR_CODES,
  samePreferences,
  toPayload,
  validatePreferencesDraft,
  type FoodPreference,
  type PreferenceField,
  type PreferenceFieldErrors,
  type PreferredTransportMode,
  type RiskTolerance,
  type TravelPace,
  type TravelPreferenceOptions,
  type TravelPreferences,
} from './travelPreferencesTypes';

interface TravelPreferencesFormProps {
  options: TravelPreferenceOptions;
  initialPreferences: TravelPreferences;
  onSaved?: (preferences: TravelPreferences) => void;
  /** Called for 401/403 so the page can show the session or permission state. */
  onAccessProblem?: (kind: Extract<PreferencesFailureKind, 'sessionExpired' | 'forbidden'>) => void;
  /** Optional SPA router handler when confirming leave-with-unsaved-changes on in-app links. */
  onNavigate?: (href: string) => void;
}

type Feedback = { tone: 'success' | 'error' | 'warning'; message: string };

const chipBase =
  'inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-medium transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#174B4A]';
const chipActive = 'border-[#174B4A] bg-[#174B4A] text-white shadow-xs';
const chipIdle = 'border-[#DCE2DD] bg-white text-[#1C2928] hover:border-[#174B4A]/40 hover:bg-[#F7F5EF]';

const GROUPED_PICKER_THRESHOLD = 12;
const UNDO_WINDOW_MS = 5000;

function resolvePresetDraft(preset: TravelPreferencePreset, options: TravelPreferenceOptions): TravelPreferences {
  const candidates = new Set(preset.interestCandidates.map(foldVietnamese));
  const interests: string[] = [];
  for (const option of options.interests) {
    if (interests.length >= MAX_INTERESTS) break;
    const keyMatch = candidates.has(foldVietnamese(option.key));
    const labelMatch = candidates.has(foldVietnamese(option.label ?? interestLabel(option.key)));
    if (keyMatch || labelMatch) {
      interests.push(option.key);
    }
  }

  return {
    interests,
    preferredTransportMode:
      preset.preferredTransportMode && options.preferredTransportModes.includes(preset.preferredTransportMode)
        ? preset.preferredTransportMode
        : null,
    travelPace:
      preset.travelPace && options.travelPaces.includes(preset.travelPace) ? preset.travelPace : null,
    riskTolerance:
      preset.riskTolerance && options.riskTolerances.includes(preset.riskTolerance) ? preset.riskTolerance : null,
    foodPreferences: preset.foodPreferences.filter((food) => options.foodPreferences.includes(food)),
    updatedAtUtc: null,
  };
}

function buildPreferenceSummary(draft: TravelPreferences): string {
  const parts: string[] = [];
  if (draft.interests.length > 0) parts.push(`${draft.interests.length} sở thích`);
  if (draft.preferredTransportMode) parts.push(optionLabel(transportLabels, draft.preferredTransportMode));
  if (draft.travelPace) parts.push(optionLabel(paceLabels, draft.travelPace));
  if (draft.riskTolerance) parts.push(`Rủi ro ${optionLabel(riskLabels, draft.riskTolerance).toLowerCase()}`);
  return parts.length > 0 ? parts.join(' · ') : 'Chưa chọn ưu tiên nào';
}

function FieldError({ id, code }: { id: string; code?: string }) {
  if (!code) return null;
  return (
    <p id={id} className="text-xs font-semibold text-[#8C1030]" role="alert">
      {preferenceErrorText(code)}
    </p>
  );
}

function SectionBadge({ label }: { label: string }) {
  return (
    <span
      aria-hidden="true"
      className="rounded-md border border-[#DCE2DD] bg-[#F7F5EF] px-2 py-0.5 text-[10px] font-semibold normal-case tracking-normal text-[#5B6E69]"
    >
      {label}
    </span>
  );
}

export function TravelPreferencesForm({
  options: catalog,
  initialPreferences,
  onSaved,
  onAccessProblem,
  onNavigate,
}: TravelPreferencesFormProps) {
  const options = useMemo(() => ({
    ...catalog,
    interests: catalog.interests.filter((item, i, all) => all.findIndex(other => other.key === item.key) === i),
  }), [catalog]);
  const [baseline, setBaseline] = useState<TravelPreferences>(initialPreferences);
  const [draft, setDraft] = useState<TravelPreferences>(initialPreferences);
  const [fieldErrors, setFieldErrors] = useState<PreferenceFieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [confirmingClear, setConfirmingClear] = useState(false);
  const [pendingLeaveHref, setPendingLeaveHref] = useState<string | null>(null);
  const [interestSearch, setInterestSearch] = useState('');
  const [activeInterestGroup, setActiveInterestGroup] = useState<'all' | InterestGroupId>('all');
  const [undoInterests, setUndoInterests] = useState<string[] | null>(null);
  const undoTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const dirty = useMemo(() => !samePreferences(toPayload(draft), toPayload(baseline)), [draft, baseline]);
  const hasAnySelection =
    draft.interests.length > 0 ||
    draft.preferredTransportMode !== null ||
    draft.travelPace !== null ||
    draft.foodPreferences.length > 0 ||
    draft.riskTolerance !== null;
  const useGroupedInterestPicker = options.interests.length > GROUPED_PICKER_THRESHOLD;
  const atInterestLimit = draft.interests.length >= MAX_INTERESTS;

  const clearUndo = useCallback(() => {
    if (undoTimerRef.current) {
      clearTimeout(undoTimerRef.current);
      undoTimerRef.current = null;
    }
    setUndoInterests(null);
  }, []);

  useEffect(() => () => clearUndo(), [clearUndo]);

  const interestLabelByKey = useMemo(() => {
    const map = new Map<string, string>();
    for (const option of options.interests) {
      map.set(option.key, option.label ?? interestLabel(option.key));
    }
    return map;
  }, [options.interests]);

  const interestGroups = useMemo(
    () => groupInterestOptions(options.interests, (option) => option.label ?? interestLabel(option.key)),
    [options.interests],
  );

  const visibleInterestGroups = useMemo(() => {
    const query = interestSearch.trim();
    return interestGroups
      .filter((group) => activeInterestGroup === 'all' || group.id === activeInterestGroup)
      .map((group) => ({
        ...group,
        items: query
          ? group.items.filter((item) => matchesInterestQuery(item.option, item.label, query))
          : group.items,
      }))
      .filter((group) => group.items.length > 0);
  }, [interestGroups, activeInterestGroup, interestSearch]);

  const clearMessages = useCallback((field?: PreferenceField) => {
    setFeedback(null);
    setFormError(null);
    if (field) {
      setFieldErrors((previous) => ({ ...previous, [field]: undefined }));
    }
  }, []);

  const submitDraft = useCallback(async (): Promise<boolean> => {
    if (submitting) return false;
    clearMessages();

    const payload = toPayload(draft);
    const clientErrors = validatePreferencesDraft(payload);
    if (Object.keys(clientErrors).length > 0) {
      setFieldErrors(clientErrors);
      return false;
    }

    setSubmitting(true);
    try {
      const result = await updateTravelPreferences(payload);
      if (result.ok) {
        setBaseline(result.data);
        setDraft(result.data);
        setFieldErrors({});
        clearUndo();
        markTourRecommendationsStale();
        setFeedback({ tone: 'success', message: preferenceMessages.locked.MSG21 });
        onSaved?.(result.data);
        return true;
      }

      if (result.kind === 'validation') {
        setFieldErrors(result.fieldErrors ?? {});
        if (result.formErrorCode || Object.keys(result.fieldErrors ?? {}).length === 0) {
          setFormError(preferenceErrorText(result.formErrorCode));
        }
        return false;
      }

      if (result.kind === 'sessionExpired' || result.kind === 'forbidden') {
        onAccessProblem?.(result.kind);
        return false;
      }

      setFeedback({ tone: 'error', message: preferenceMessages.locked.MSG127 });
      return false;
    } finally {
      setSubmitting(false);
    }
  }, [clearMessages, clearUndo, draft, onAccessProblem, onSaved, submitting]);

  // MSG23: warn before the browser closes/reloads with unsaved changes.
  useEffect(() => {
    if (!dirty) return undefined;
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = preferenceMessages.locked.MSG23;
      return preferenceMessages.locked.MSG23;
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [dirty]);

  // MSG23: intercept in-app link clicks and open the leave confirmation modal with Save & Leave.
  useEffect(() => {
    if (!dirty) return undefined;
    const onClick = (event: MouseEvent) => {
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey) return;
      const anchor = (event.target as Element | null)?.closest?.('a[href]');
      if (!anchor || anchor.getAttribute('target') === '_blank') return;
      const href = anchor.getAttribute('href');
      if (!href) return;
      event.preventDefault();
      event.stopPropagation();
      setPendingLeaveHref(href);
    };
    document.addEventListener('click', onClick, true);
    return () => document.removeEventListener('click', onClick, true);
  }, [dirty]);

  // Keyboard shortcuts: Esc clears search/modals, Ctrl/Cmd+S submits when dirty.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        if (pendingLeaveHref) {
          setPendingLeaveHref(null);
          return;
        }
        if (confirmingClear) {
          setConfirmingClear(false);
          return;
        }
        if (interestSearch) {
          setInterestSearch('');
        }
      } else if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') {
        event.preventDefault();
        if (!submitting && dirty) {
          void submitDraft();
        }
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [confirmingClear, dirty, interestSearch, pendingLeaveHref, submitDraft, submitting]);

  const navigateAway = (href: string) => {
    setPendingLeaveHref(null);
    if (onNavigate) {
      onNavigate(href);
      return;
    }
    window.location.assign(href);
  };

  const toggleInterest = (key: string) => {
    clearUndo();
    clearMessages('interests');
    if (!draft.interests.includes(key) && draft.interests.length >= MAX_INTERESTS) {
      setFieldErrors((previous) => ({ ...previous, interests: PREFERENCE_ERROR_CODES.tooManyInterests }));
      return;
    }
    setDraft((previous) => ({
      ...previous,
      interests: previous.interests.includes(key)
        ? previous.interests.filter((item) => item !== key)
        : [...previous.interests, key],
    }));
  };

  const toggleFood = (key: FoodPreference) => {
    clearMessages('foodPreferences');
    setDraft((previous) => {
      if (previous.foodPreferences.includes(key)) {
        return { ...previous, foodPreferences: previous.foodPreferences.filter((item) => item !== key) };
      }
      // D-05: NoRestriction is exclusive; picking one side clears the other.
      const next =
        key === FOOD_NO_RESTRICTION
          ? [key]
          : [...previous.foodPreferences.filter((item) => item !== FOOD_NO_RESTRICTION), key];
      return { ...previous, foodPreferences: next };
    });
  };

  const selectTransport = (value: PreferredTransportMode | null) => {
    clearMessages('preferredTransportMode');
    setDraft((previous) => ({
      ...previous,
      preferredTransportMode: value === null || previous.preferredTransportMode === value ? null : value,
    }));
  };

  const selectPace = (value: TravelPace | null) => {
    clearMessages('travelPace');
    setDraft((previous) => ({
      ...previous,
      travelPace: value === null || previous.travelPace === value ? null : value,
    }));
  };

  const selectRisk = (value: RiskTolerance | null) => {
    clearMessages('riskTolerance');
    setDraft((previous) => ({
      ...previous,
      riskTolerance: value === null || previous.riskTolerance === value ? null : value,
    }));
  };

  const clearInterestsOnly = () => {
    if (draft.interests.length === 0) return;
    clearUndo();
    clearMessages('interests');
    const previousInterests = [...draft.interests];
    setDraft((previous) => ({ ...previous, interests: [] }));
    setUndoInterests(previousInterests);
    undoTimerRef.current = setTimeout(() => {
      setUndoInterests(null);
      undoTimerRef.current = null;
    }, UNDO_WINDOW_MS);
  };

  const restoreUndoInterests = () => {
    if (!undoInterests) return;
    const restored = [...undoInterests];
    clearUndo();
    clearMessages('interests');
    setDraft((previous) => ({ ...previous, interests: restored }));
  };

  const applyPreset = (preset: TravelPreferencePreset) => {
    clearUndo();
    clearMessages();
    setFieldErrors({});
    const next = resolvePresetDraft(preset, options);
    setDraft((previous) => ({
      ...next,
      interests: next.interests.length > 0 ? next.interests : previous.interests,
      updatedAtUtc: previous.updatedAtUtc,
    }));
  };

  const confirmClear = () => {
    clearUndo();
    setConfirmingClear(false);
    clearMessages();
    setFieldErrors({});
    setInterestSearch('');
    setActiveInterestGroup('all');
    setDraft({ ...EMPTY_PREFERENCES, interests: [], foodPreferences: [], updatedAtUtc: baseline.updatedAtUtc });
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    await submitDraft();
  };

  const progressPercent = Math.min(100, Math.round((draft.interests.length / MAX_INTERESTS) * 100));

  const renderInterestChip = (optionKey: string, label: string) => {
    const selected = draft.interests.includes(optionKey);
    const dimmed = !selected && atInterestLimit;
    return (
      <button
        type="button"
        key={optionKey}
        aria-pressed={selected}
        disabled={submitting}
        onClick={() => toggleInterest(optionKey)}
        className={`${chipBase} ${selected ? chipActive : chipIdle} ${dimmed ? 'opacity-40 hover:opacity-80' : ''}`}
      >
        {selected ? <span aria-hidden="true">✓</span> : null}
        {label}
      </button>
    );
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-6" aria-label="Biểu mẫu sở thích du lịch" noValidate>
      {/* Quick Presets */}
      <section className="rounded-xl border border-[#DCE2DD] bg-[#F7F5EF] p-3.5 space-y-2" aria-label="Chọn nhanh theo gu du lịch">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-bold text-[#1C2928]">Chọn nhanh theo gu du lịch</span>
          <span className="text-[11px] text-[#5B6E69]">Điền mẫu 1 chạm rồi bạn có thể chỉnh lại</span>
        </div>
        <div className="flex flex-wrap gap-2">
          {TRAVEL_PREFERENCE_PRESETS.map((preset) => {
            const resolved = resolvePresetDraft(preset, options);
            const active =
              hasAnySelection &&
              samePreferences(toPayload({ ...draft, foodPreferences: draft.foodPreferences }), toPayload(resolved));
            return (
              <button
                key={preset.id}
                type="button"
                disabled={submitting}
                onClick={() => applyPreset(preset)}
                className={`cursor-pointer rounded-full border px-3 py-1.5 text-xs font-semibold transition ${
                  active
                    ? 'border-[#174B4A] bg-[#174B4A] text-white'
                    : 'border-[#DCE2DD] bg-white text-[#1C2928] hover:border-[#174B4A]/50'
                }`}
              >
                {preset.label}
              </button>
            );
          })}
        </div>
      </section>

      {/* 1. Interests */}
      <fieldset className="space-y-3.5" aria-labelledby="interests-legend" aria-describedby="interests-hint interests-error">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <h3 id="interests-legend" className="text-sm font-bold text-[#1C2928]">
              1. Sở thích trải nghiệm
            </h3>
            <SectionBadge label={`Chọn nhiều · tối đa ${MAX_INTERESTS}`} />
          </div>
          <span
            className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-bold ${
              atInterestLimit
                ? 'bg-[#FEF3E2] text-[#9A5B04]'
                : draft.interests.length > 0
                  ? 'bg-[#E8F0EA] text-[#174B4A]'
                  : 'bg-[#F2F4F2] text-[#5B6E69]'
            }`}
          >
            {draft.interests.length} / {MAX_INTERESTS}
          </span>
        </div>

        <p
          id="interests-hint"
          className={`text-xs ${
            draft.interests.length === 0
              ? 'font-medium text-[#174B4A]'
              : atInterestLimit
                ? 'font-semibold text-[#9A5B04]'
                : 'text-[#5B6E69]'
          }`}
        >
          {draft.interests.length === 0
            ? 'Chọn ít nhất 1 chủ đề để nhận Tour gợi ý phù hợp dành riêng cho bạn.'
            : atInterestLimit
              ? 'Đã chọn đủ 10/10 sở thích — chạm vào mục đã chọn để bỏ bớt trước khi chọn thêm.'
              : `Sẵn sàng gợi ý Tour & lịch trình. Đã chọn: ${draft.interests.length} / ${MAX_INTERESTS}`}
        </p>

        <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#E8ECE9]" aria-hidden="true">
          <div
            className={`h-full rounded-full transition-all duration-200 ${
              atInterestLimit ? 'bg-[#C27803]' : 'bg-[#174B4A]'
            }`}
            style={{ width: `${progressPercent}%` }}
          />
        </div>

        <FieldError id="interests-error" code={fieldErrors.interests} />

        {undoInterests ? (
          <div
            role="status"
            className="flex items-center justify-between gap-2 rounded-xl border border-[#DCE2DD] bg-[#F7F5EF] px-3 py-2 text-xs"
          >
            <span className="text-[#1C2928]">Đã bỏ chọn {undoInterests.length} sở thích.</span>
            <button
              type="button"
              onClick={restoreUndoInterests}
              className="cursor-pointer font-bold text-[#174B4A] hover:underline"
            >
              Hoàn tác
            </button>
          </div>
        ) : null}

        {draft.interests.length > 0 ? (
          <div className="rounded-xl border border-[#174B4A]/20 bg-[#E8F0EA]/70 p-3">
            <div className="mb-2 flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-[#174B4A]">Đang chọn ({draft.interests.length})</span>
              <button
                type="button"
                disabled={submitting}
                onClick={clearInterestsOnly}
                className="cursor-pointer text-xs font-semibold text-[#174B4A] underline-offset-2 hover:underline disabled:opacity-50"
              >
                Bỏ chọn hết
              </button>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {draft.interests.map((key) => {
                const label = interestLabelByKey.get(key) ?? interestLabel(key);
                return (
                  <span
                    key={key}
                    className="inline-flex items-center gap-1 rounded-full bg-[#174B4A] py-1 pl-3 pr-1.5 text-xs font-medium text-white"
                  >
                    <span>{label}</span>
                    <button
                      type="button"
                      disabled={submitting}
                      aria-label={`Bỏ chọn ${label}`}
                      onClick={() => toggleInterest(key)}
                      className="inline-flex h-5 w-5 cursor-pointer items-center justify-center rounded-full text-xs text-white/80 transition hover:bg-white/20 hover:text-white focus-visible:outline-2 focus-visible:outline-white"
                    >
                      ×
                    </button>
                  </span>
                );
              })}
            </div>
          </div>
        ) : null}

        {options.interests.length === 0 ? (
          <p className="rounded-lg bg-[#F7F5EF] p-3 text-xs text-[#5B6E69]">{preferenceMessages.catalog.emptyInterests}</p>
        ) : useGroupedInterestPicker ? (
          <div className="space-y-3">
            <div className="relative">
              <svg
                className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#5B6E69]"
                fill="none"
                stroke="currentColor"
                strokeWidth={2}
                viewBox="0 0 24 24"
                aria-hidden="true"
              >
                <circle cx="11" cy="11" r="7" />
                <path strokeLinecap="round" d="M20 20l-3.5-3.5" />
              </svg>
              <input
                type="search"
                value={interestSearch}
                onChange={(event) => setInterestSearch(event.target.value)}
                aria-label="Tìm kiếm sở thích"
                placeholder="Tìm nhanh sở thích..."
                className="w-full rounded-xl border border-[#DCE2DD] bg-[#F7F5EF] py-2.5 pr-9 pl-9 text-xs text-[#1C2928] placeholder:text-[#7A8C87] focus:border-[#174B4A] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#174B4A]/20"
              />
              {interestSearch ? (
                <button
                  type="button"
                  aria-label="Xóa từ khóa tìm kiếm"
                  onClick={() => setInterestSearch('')}
                  className="absolute top-1/2 right-2.5 inline-flex h-6 w-6 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full text-sm font-bold text-[#5B6E69] hover:bg-[#DCE2DD]/60 hover:text-[#1C2928]"
                >
                  ×
                </button>
              ) : null}
            </div>

            <div role="tablist" aria-label="Nhóm sở thích" className="flex flex-wrap gap-1.5">
              <button
                type="button"
                role="tab"
                aria-selected={activeInterestGroup === 'all'}
                onClick={() => setActiveInterestGroup('all')}
                className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition ${
                  activeInterestGroup === 'all'
                    ? 'border-[#174B4A] bg-[#174B4A] text-white'
                    : 'border-[#DCE2DD] bg-white text-[#5B6E69] hover:border-[#174B4A]/40 hover:text-[#1C2928]'
                }`}
              >
                <span>Tất cả</span>
                <span className="text-[11px] opacity-80">({options.interests.length})</span>
              </button>
              {interestGroups.map((group) => {
                const isActive = activeInterestGroup === group.id;
                const selectedInGroup = group.items.filter((item) => draft.interests.includes(item.option.key)).length;
                return (
                  <button
                    type="button"
                    role="tab"
                    key={group.id}
                    aria-selected={isActive}
                    onClick={() => setActiveInterestGroup(group.id)}
                    className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition ${
                      isActive
                        ? 'border-[#174B4A] bg-[#174B4A] text-white'
                        : 'border-[#DCE2DD] bg-white text-[#5B6E69] hover:border-[#174B4A]/40 hover:text-[#1C2928]'
                    }`}
                  >
                    <span>{group.label}</span>
                    {selectedInGroup > 0 ? (
                      <span
                        className={`inline-flex h-4 min-w-4 items-center justify-center rounded-full px-1 text-[10px] font-bold ${
                          isActive ? 'bg-white text-[#174B4A]' : 'bg-[#174B4A] text-white'
                        }`}
                      >
                        {selectedInGroup}
                      </span>
                    ) : null}
                  </button>
                );
              })}
            </div>

            {visibleInterestGroups.length === 0 ? (
              <div className="rounded-xl bg-[#F7F5EF] p-4 text-center text-xs text-[#5B6E69]">
                <p>Không tìm thấy sở thích phù hợp với &ldquo;{interestSearch.trim()}&rdquo;.</p>
                <button
                  type="button"
                  onClick={() => {
                    setInterestSearch('');
                    setActiveInterestGroup('all');
                  }}
                  className="mt-2 cursor-pointer font-bold text-[#174B4A] underline"
                >
                  Xóa từ khóa
                </button>
              </div>
            ) : (
              <div className="space-y-4 pt-1">
                {visibleInterestGroups.map((group, index) => {
                  const selectedInGroup = group.items.filter((item) => draft.interests.includes(item.option.key)).length;
                  return (
                    <div
                      key={group.id}
                      className={index > 0 ? 'space-y-2 border-t border-[#DCE2DD]/60 pt-3' : 'space-y-2'}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="text-[11px] font-bold uppercase tracking-wider text-[#5B6E69]">
                          {group.label}
                        </h3>
                        <span className="text-[11px] text-[#5B6E69]">
                          {selectedInGroup > 0 ? `Đã chọn ${selectedInGroup} / ${group.items.length}` : `${group.items.length} chủ đề`}
                        </span>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {group.items.map(({ option, label }) => renderInterestChip(option.key, label))}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        ) : (
          <div className="flex flex-wrap gap-2">
            {options.interests.map((option) => renderInterestChip(option.key, option.label ?? interestLabel(option.key)))}
          </div>
        )}
      </fieldset>

      {/* 2. Transport */}
      <fieldset className="space-y-2.5 border-t border-[#DCE2DD] pt-5" aria-labelledby="transport-legend" aria-describedby="transport-error">
        <div className="flex items-start justify-between gap-2">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h3 id="transport-legend" className="text-sm font-bold text-[#1C2928]">
                2. Phương tiện ưu tiên
              </h3>
              <SectionBadge label="Chọn 1" />
            </div>
            <p className="mt-0.5 text-xs text-[#5B6E69]">
              Bỏ trống hoặc chạm lại nếu bạn không ưu tiên phương tiện cố định
            </p>
          </div>
          {draft.preferredTransportMode ? (
            <button
              type="button"
              disabled={submitting}
              onClick={() => selectTransport(null)}
              aria-label="Bỏ chọn Phương tiện ưu tiên"
              className="cursor-pointer text-xs font-semibold text-[#174B4A] hover:underline"
            >
              Bỏ chọn
            </button>
          ) : null}
        </div>
        <div className="flex flex-wrap gap-2">
          {options.preferredTransportModes.map((key) => {
            const selected = draft.preferredTransportMode === key;
            return (
              <button
                type="button"
                key={key}
                aria-pressed={selected}
                disabled={submitting}
                onClick={() => selectTransport(key)}
                className={`${chipBase} ${selected ? chipActive : chipIdle}`}
              >
                {selected ? <span aria-hidden="true">✓</span> : null}
                {optionLabel(transportLabels, key)}
              </button>
            );
          })}
        </div>
        {draft.preferredTransportMode === 'PublicTransit' ? (
          <p className="rounded-lg border border-[#DCE2DD] bg-[#F7F5EF] px-3 py-2 text-[11px] text-[#5B6E69]">
            Dùng cho gợi ý Tour; tính năng Tạo lịch trình cá nhân hiện ưu tiên điền sẵn Đi bộ, Xe máy và Ô tô / Taxi.
          </p>
        ) : null}
        <FieldError id="transport-error" code={fieldErrors.preferredTransportMode} />
      </fieldset>

      {/* 3. Pace (3-col Segmented Control + dynamic description) */}
      <fieldset className="space-y-2.5 border-t border-[#DCE2DD] pt-5" aria-labelledby="pace-legend" aria-describedby="pace-error">
        <div className="flex items-start justify-between gap-2">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h3 id="pace-legend" className="text-sm font-bold text-[#1C2928]">
                3. Nhịp độ du lịch
              </h3>
              <SectionBadge label="Chọn 1" />
            </div>
            <p className="mt-0.5 text-xs text-[#5B6E69]">Điều chỉnh mật độ điểm đến mỗi ngày trong lịch trình</p>
          </div>
          {draft.travelPace ? (
            <button
              type="button"
              disabled={submitting}
              onClick={() => selectPace(null)}
              aria-label="Bỏ chọn Nhịp độ du lịch"
              className="cursor-pointer text-xs font-semibold text-[#174B4A] hover:underline"
            >
              Bỏ chọn
            </button>
          ) : null}
        </div>
        <div className="grid grid-cols-3 gap-1 rounded-xl border border-[#DCE2DD] bg-[#F7F5EF] p-1">
          {options.travelPaces.map((key) => {
            const selected = draft.travelPace === key;
            return (
              <button
                type="button"
                key={key}
                aria-pressed={selected}
                disabled={submitting}
                onClick={() => selectPace(key)}
                className={`cursor-pointer rounded-lg px-2 py-2.5 text-center text-xs font-semibold transition focus-visible:outline-2 focus-visible:outline-[#174B4A] ${
                  selected ? 'bg-[#174B4A] text-white shadow-xs' : 'text-[#5B6E69] hover:text-[#1C2928]'
                }`}
              >
                {optionLabel(paceLabels, key)}
              </button>
            );
          })}
        </div>
        <p
          className={`rounded-lg px-3 py-2 text-xs ${
            draft.travelPace ? 'bg-[#E8F0EA]/70 text-[#174B4A]' : 'bg-[#F7F5EF] text-[#5B6E69]'
          }`}
        >
          {draft.travelPace
            ? paceDescriptions[draft.travelPace]
            : 'Chưa chọn — TripMate sẽ tự cân đối mật độ điểm dừng phù hợp theo lịch trình.'}
        </p>
        <FieldError id="pace-error" code={fieldErrors.travelPace} />
      </fieldset>

      {/* 4. Food */}
      <fieldset className="space-y-2.5 border-t border-[#DCE2DD] pt-5" aria-labelledby="food-legend" aria-describedby="food-error">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h3 id="food-legend" className="text-sm font-bold text-[#1C2928]">
              4. Chế độ ăn uống
            </h3>
            <SectionBadge label="Chọn nhiều" />
          </div>
          <p className="mt-0.5 text-xs text-[#5B6E69]">
            Dùng để ưu tiên quán ăn phù hợp, không ẩn các điểm tham quan khác. Chọn “Không kiêng cữ” sẽ tự bỏ các mục
            kiêng.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {options.foodPreferences.map((key) => {
            const selected = draft.foodPreferences.includes(key);
            return (
              <button
                type="button"
                key={key}
                aria-pressed={selected}
                disabled={submitting}
                onClick={() => toggleFood(key)}
                className={`${chipBase} ${selected ? chipActive : chipIdle}`}
              >
                {selected ? <span aria-hidden="true">✓</span> : null}
                {optionLabel(foodLabels, key)}
              </button>
            );
          })}
        </div>
        <FieldError id="food-error" code={fieldErrors.foodPreferences} />
      </fieldset>

      {/* 5. Risk tolerance (3-col Segmented Control + dynamic description) */}
      <fieldset className="space-y-2.5 border-t border-[#DCE2DD] pt-5" aria-labelledby="risk-legend" aria-describedby="risk-hint risk-error">
        <div className="flex items-start justify-between gap-2">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h3 id="risk-legend" className="text-sm font-bold text-[#1C2928]">
                5. Mức độ chấp nhận rủi ro
              </h3>
              <SectionBadge label="Chọn 1" />
            </div>
            <p id="risk-hint" className="mt-0.5 text-xs text-[#5B6E69]">
              Mức sẵn sàng thử trải nghiệm mới; cảnh báo an toàn vẫn luôn được ưu tiên.
            </p>
          </div>
          {draft.riskTolerance ? (
            <button
              type="button"
              disabled={submitting}
              onClick={() => selectRisk(null)}
              aria-label="Bỏ chọn Mức độ chấp nhận rủi ro"
              className="cursor-pointer text-xs font-semibold text-[#174B4A] hover:underline"
            >
              Bỏ chọn
            </button>
          ) : null}
        </div>
        <div className="grid grid-cols-3 gap-1 rounded-xl border border-[#DCE2DD] bg-[#F7F5EF] p-1">
          {options.riskTolerances.map((key) => {
            const selected = draft.riskTolerance === key;
            return (
              <button
                type="button"
                key={key}
                aria-pressed={selected}
                disabled={submitting}
                onClick={() => selectRisk(key)}
                className={`cursor-pointer rounded-lg px-2 py-2.5 text-center text-xs font-semibold transition focus-visible:outline-2 focus-visible:outline-[#174B4A] ${
                  selected ? 'bg-[#174B4A] text-white shadow-xs' : 'text-[#5B6E69] hover:text-[#1C2928]'
                }`}
              >
                {optionLabel(riskLabels, key)}
              </button>
            );
          })}
        </div>
        <p
          className={`rounded-lg px-3 py-2 text-xs ${
            draft.riskTolerance ? 'bg-[#E8F0EA]/70 text-[#174B4A]' : 'bg-[#F7F5EF] text-[#5B6E69]'
          }`}
        >
          {draft.riskTolerance
            ? riskDescriptions[draft.riskTolerance]
            : 'Chưa chọn — hệ thống ưu tiên lộ trình cân bằng và an toàn mặc định.'}
        </p>
        <FieldError id="risk-error" code={fieldErrors.riskTolerance} />
      </fieldset>

      {/* Sticky Bottom Save Bar */}
      <div className="sticky bottom-0 z-20 -mx-6 -mb-6 space-y-2.5 rounded-b-2xl border-t border-[#DCE2DD] bg-white/95 px-6 py-3.5 backdrop-blur sm:-mx-8 sm:-mb-8 sm:px-8">
        {confirmingClear ? (
          <div
            role="alertdialog"
            aria-labelledby="clear-confirm-text"
            className="rounded-xl border border-[#F6DCAE] bg-[#FEF3E2] p-3.5"
          >
            <p id="clear-confirm-text" className="text-xs font-semibold text-[#7C4A03]">
              {preferenceMessages.catalog.clearConfirm}
            </p>
            <div className="mt-2.5 flex gap-2">
              <button type="button" onClick={confirmClear} className={`${chipBase} ${chipActive}`}>
                Xác nhận đặt lại
              </button>
              <button type="button" onClick={() => setConfirmingClear(false)} className={`${chipBase} ${chipIdle}`}>
                Hủy
              </button>
            </div>
          </div>
        ) : null}

        <div aria-live="polite" className="space-y-2">
          {feedback ? (
            <FeedbackAlert tone={feedback.tone}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span>{feedback.message}</span>
                {feedback.tone === 'success' ? (
                  <div className="flex flex-wrap items-center gap-3">
                    <Link href={ROUTES.tours} className="font-bold underline hover:opacity-80">
                      Xem tour phù hợp →
                    </Link>
                    <Link href={ROUTES.plan} className="font-bold underline hover:opacity-80">
                      Tạo lịch trình AI →
                    </Link>
                  </div>
                ) : feedback.tone === 'error' ? (
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => void submitDraft()}
                    className="cursor-pointer rounded-lg bg-[#8C1030] px-3 py-1 text-xs font-bold text-white hover:opacity-90"
                  >
                    Thử lưu lại
                  </button>
                ) : null}
              </div>
            </FeedbackAlert>
          ) : null}
          {formError ? <FeedbackAlert tone="warning">{formError}</FeedbackAlert> : null}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setConfirmingClear(true)}
              disabled={submitting || !hasAnySelection}
              className="inline-flex min-h-[40px] shrink-0 cursor-pointer items-center rounded-xl border border-[#DCE2DD] bg-white px-3.5 py-2 text-xs font-semibold text-[#5B6E69] transition hover:bg-[#F7F5EF] hover:text-[#1C2928] disabled:cursor-not-allowed disabled:opacity-45"
            >
              Đặt lại tất cả
            </button>
            <span className="truncate text-xs text-[#5B6E69]">{buildPreferenceSummary(draft)}</span>
          </div>

          <div className="flex shrink-0 items-center gap-2.5">
            {dirty ? (
              <span className="inline-flex items-center rounded-full bg-[#FEF3E2] px-2.5 py-1 text-[11px] font-semibold text-[#9A5B04]">
                Có thay đổi chưa lưu
              </span>
            ) : hasAnySelection ? (
              <span className="inline-flex items-center rounded-full bg-[#E8F0EA] px-2.5 py-1 text-[11px] font-semibold text-[#174B4A]">
                Đã đồng bộ
              </span>
            ) : null}
            <ActionButton
              type="submit"
              variant="primary"
              loading={submitting}
              className="!bg-[#174B4A] hover:!bg-[#103B39] sm:min-w-[160px]"
            >
              Lưu sở thích
            </ActionButton>
          </div>
        </div>
      </div>

      {/* MSG23 Leave Confirmation Modal with Save & Leave */}
      {pendingLeaveHref ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="leave-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#1C2928]/45 p-4"
        >
          <div className="w-full max-w-sm space-y-3 rounded-2xl border border-[#DCE2DD] bg-white p-5 shadow-xl">
            <h2 id="leave-modal-title" className="text-sm font-bold text-[#1C2928]">
              Bạn có thay đổi chưa lưu
            </h2>
            <p className="text-xs leading-relaxed text-[#5B6E69]">{preferenceMessages.locked.MSG23}</p>
            <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => navigateAway(pendingLeaveHref)}
                className="cursor-pointer rounded-xl border border-[#DCE2DD] bg-white px-3 py-2 text-xs font-semibold text-[#5B6E69] hover:bg-[#F7F5EF]"
              >
                Rời trang
              </button>
              <button
                type="button"
                onClick={() => setPendingLeaveHref(null)}
                className="cursor-pointer rounded-xl border border-[#DCE2DD] bg-white px-3 py-2 text-xs font-semibold text-[#1C2928] hover:bg-[#F7F5EF]"
              >
                Ở lại
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={() => {
                  const target = pendingLeaveHref;
                  void submitDraft().then((ok) => {
                    if (ok && target) navigateAway(target);
                    else setPendingLeaveHref(null);
                  });
                }}
                className="cursor-pointer rounded-xl bg-[#174B4A] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#103B39] disabled:opacity-50"
              >
                Lưu &amp; thoát
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </form>
  );
}
