'use client';

import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';

import { ActionButton } from '@/components/ui/ActionButton';
import { FeedbackAlert } from '@/components/ui/FeedbackAlert';
import { markTourRecommendationsStale } from '@/features/public/tours/utils/recommendationSync';

import {
  groupInterestOptions,
  matchesInterestQuery,
  type InterestGroupId,
} from './resources/interestGroups';
import {
  foodLabels,
  interestLabel,
  optionLabel,
  paceLabels,
  riskLabels,
  transportLabels,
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
}

type Feedback = { tone: 'success' | 'error' | 'warning'; message: string };

const chipBase =
  'inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-medium transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#174B4A]';
const chipActive = 'border-[#174B4A] bg-[#174B4A] text-white shadow-xs';
const chipIdle = 'border-[#DCE2DD] bg-white text-[#1C2928] hover:border-[#174B4A]/40 hover:bg-[#F7F5EF]';

const GROUPED_PICKER_THRESHOLD = 12;

const transportIcons: Record<PreferredTransportMode, string> = {
  Walking: 'directions_walk',
  Motorbike: 'two_wheeler',
  Car: 'directions_car',
  PublicTransit: 'directions_bus',
};

const paceIcons: Record<TravelPace, string> = {
  Relaxed: 'self_improvement',
  Moderate: 'directions_walk',
  Fast: 'bolt',
};

const riskIcons: Record<RiskTolerance, string> = {
  Low: 'verified_user',
  Medium: 'explore',
  High: 'terrain',
};

function FieldError({ id, code }: { id: string; code?: string }) {
  if (!code) return null;
  return (
    <p id={id} className="text-xs font-semibold text-[#8C1030]" role="alert">
      {preferenceErrorText(code)}
    </p>
  );
}

export function TravelPreferencesForm({
  options,
  initialPreferences,
  onSaved,
  onAccessProblem,
}: TravelPreferencesFormProps) {
  const [baseline, setBaseline] = useState<TravelPreferences>(initialPreferences);
  const [draft, setDraft] = useState<TravelPreferences>(initialPreferences);
  const [fieldErrors, setFieldErrors] = useState<PreferenceFieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [confirmingClear, setConfirmingClear] = useState(false);
  const [interestSearch, setInterestSearch] = useState('');
  const [activeInterestGroup, setActiveInterestGroup] = useState<'all' | InterestGroupId>('all');

  const dirty = useMemo(() => !samePreferences(toPayload(draft), toPayload(baseline)), [draft, baseline]);
  const useGroupedInterestPicker = options.interests.length > GROUPED_PICKER_THRESHOLD;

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

  const atInterestLimit = draft.interests.length >= MAX_INTERESTS;

  // MSG23: warn before the browser leaves the page with unsaved changes.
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

  // MSG23: confirm in-app link navigation (account tabs, breadcrumb) with unsaved changes.
  useEffect(() => {
    if (!dirty) return undefined;
    const onClick = (event: MouseEvent) => {
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey) return;
      const anchor = (event.target as Element | null)?.closest?.('a[href]');
      if (!anchor || anchor.getAttribute('target') === '_blank') return;
      if (!window.confirm(preferenceMessages.locked.MSG23)) {
        event.preventDefault();
        event.stopPropagation();
      }
    };
    document.addEventListener('click', onClick, true);
    return () => document.removeEventListener('click', onClick, true);
  }, [dirty]);

  const clearMessages = (field?: PreferenceField) => {
    setFeedback(null);
    setFormError(null);
    if (field) {
      setFieldErrors((previous) => ({ ...previous, [field]: undefined }));
    }
  };

  const toggleInterest = (key: string) => {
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

  const selectTransport = (value: PreferredTransportMode) => {
    clearMessages('preferredTransportMode');
    setDraft((previous) => ({
      ...previous,
      preferredTransportMode: previous.preferredTransportMode === value ? null : value,
    }));
  };

  const selectPace = (value: TravelPace) => {
    clearMessages('travelPace');
    setDraft((previous) => ({ ...previous, travelPace: previous.travelPace === value ? null : value }));
  };

  const selectRisk = (value: RiskTolerance) => {
    clearMessages('riskTolerance');
    setDraft((previous) => ({ ...previous, riskTolerance: previous.riskTolerance === value ? null : value }));
  };

  const clearInterestsOnly = () => {
    clearMessages('interests');
    setDraft((previous) => ({ ...previous, interests: [] }));
  };

  const confirmClear = () => {
    setConfirmingClear(false);
    clearMessages();
    setFieldErrors({});
    setInterestSearch('');
    setActiveInterestGroup('all');
    setDraft({ ...EMPTY_PREFERENCES, interests: [], foodPreferences: [], updatedAtUtc: baseline.updatedAtUtc });
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (submitting) return;
    clearMessages();

    const payload = toPayload(draft);
    const clientErrors = validatePreferencesDraft(payload);
    if (Object.keys(clientErrors).length > 0) {
      setFieldErrors(clientErrors);
      return;
    }

    setSubmitting(true);
    try {
      const result = await updateTravelPreferences(payload);
      if (result.ok) {
        setBaseline(result.data);
        setDraft(result.data);
        setFieldErrors({});
        markTourRecommendationsStale();
        setFeedback({ tone: 'success', message: preferenceMessages.locked.MSG21 });
        onSaved?.(result.data);
        return;
      }

      if (result.kind === 'validation') {
        setFieldErrors(result.fieldErrors ?? {});
        if (result.formErrorCode || Object.keys(result.fieldErrors ?? {}).length === 0) {
          setFormError(preferenceErrorText(result.formErrorCode));
        }
        return;
      }

      if (result.kind === 'sessionExpired' || result.kind === 'forbidden') {
        onAccessProblem?.(result.kind);
        return;
      }

      setFeedback({ tone: 'error', message: preferenceMessages.locked.MSG127 });
    } finally {
      setSubmitting(false);
    }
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
        className={`${chipBase} ${selected ? chipActive : chipIdle} ${dimmed ? 'opacity-60 hover:opacity-100' : ''}`}
      >
        {selected ? (
          <span className="material-symbols-outlined text-sm" aria-hidden="true">
            check
          </span>
        ) : null}
        {label}
      </button>
    );
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-8" aria-label="Biểu mẫu sở thích du lịch" noValidate>
      <div aria-live="polite" className="space-y-3">
        {feedback ? (
          <FeedbackAlert tone={feedback.tone}>
            <span>{feedback.message}</span>
            {feedback.tone === 'success' ? (
              <Link href="/tours" className="ml-2 inline-flex items-center font-bold underline hover:opacity-80">
                Xem Tour Dành Riêng Cho Bạn →
              </Link>
            ) : null}
          </FeedbackAlert>
        ) : null}
        {formError ? <FeedbackAlert tone="warning">{formError}</FeedbackAlert> : null}
      </div>

      <div className="rounded-xl border border-[#174B4A]/20 bg-[#E6F4F1] p-4 text-xs leading-relaxed text-[#174B4A]">
        Mọi mục đều không bắt buộc. Sở thích là ràng buộc linh hoạt: TripMate dùng chúng để điền sẵn khi lập lịch
        trình và xếp hạng gợi ý, nhưng không vượt qua giờ mở cửa, ngân sách hay an toàn.
      </div>

      {/* 1. Interests */}
      <fieldset className="space-y-4" aria-describedby="interests-hint interests-error">
        <legend className="text-sm font-bold uppercase tracking-wide text-[#1C2928]">1. Sở thích trải nghiệm</legend>

        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p id="interests-hint" className="text-xs text-[#5B6E69]">
              Chọn tối đa {MAX_INTERESTS} chủ đề. Đã chọn: {draft.interests.length} / {MAX_INTERESTS}
            </p>
            <span
              className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-bold ${
                atInterestLimit
                  ? 'bg-[#FEF3E2] text-[#9A5B04]'
                  : draft.interests.length > 0
                    ? 'bg-[#E6F4F1] text-[#174B4A]'
                    : 'bg-[#F2F4F2] text-[#5B6E69]'
              }`}
            >
              {draft.interests.length} / {MAX_INTERESTS}
            </span>
          </div>
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#E8ECE9]" aria-hidden="true">
            <div
              className={`h-full rounded-full transition-all duration-200 ${
                atInterestLimit ? 'bg-[#C27803]' : 'bg-[#174B4A]'
              }`}
              style={{ width: `${progressPercent}%` }}
            />
          </div>
        </div>

        {draft.interests.length > 0 ? (
          <div className="rounded-xl border border-[#174B4A]/20 bg-[#E6F4F1]/50 p-3">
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
                      className="inline-flex h-5 w-5 cursor-pointer items-center justify-center rounded-full text-white/80 transition hover:bg-white/20 hover:text-white focus-visible:outline-2 focus-visible:outline-white"
                    >
                      <span className="material-symbols-outlined text-xs" aria-hidden="true">
                        close
                      </span>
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
              <span
                className="material-symbols-outlined pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-base text-[#5B6E69]"
                aria-hidden="true"
              >
                search
              </span>
              <input
                type="search"
                value={interestSearch}
                onChange={(event) => setInterestSearch(event.target.value)}
                aria-label="Tìm kiếm sở thích"
                placeholder="Tìm nhanh sở thích... (vd: Hải sản, Biển, Cà phê)"
                className="w-full rounded-xl border border-[#DCE2DD] bg-white py-2.5 pr-9 pl-9 text-xs text-[#1C2928] placeholder:text-[#7A8C87] focus:border-[#174B4A] focus:outline-none focus:ring-2 focus:ring-[#174B4A]/20"
              />
              {interestSearch ? (
                <button
                  type="button"
                  aria-label="Xóa từ khóa tìm kiếm"
                  onClick={() => setInterestSearch('')}
                  className="absolute top-1/2 right-2.5 inline-flex h-6 w-6 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full text-[#5B6E69] hover:bg-[#F2F4F2] hover:text-[#1C2928]"
                >
                  <span className="material-symbols-outlined text-sm" aria-hidden="true">
                    close
                  </span>
                </button>
              ) : null}
            </div>

            <div
              role="tablist"
              aria-label="Nhóm sở thích"
              className="flex flex-wrap gap-1.5"
            >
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
                    <span className="material-symbols-outlined text-sm" aria-hidden="true">
                      {group.icon}
                    </span>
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
              <div className="rounded-xl border border-[#DCE2DD] bg-[#FAFAF7] p-4 text-center text-xs text-[#5B6E69]">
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
              <div className="space-y-3">
                {visibleInterestGroups.map((group) => {
                  const selectedInGroup = group.items.filter((item) => draft.interests.includes(item.option.key)).length;
                  return (
                    <div
                      key={group.id}
                      className="rounded-xl border border-[#DCE2DD]/80 bg-[#FAFAF7] p-3.5"
                    >
                      <div className="mb-2.5 flex items-center justify-between gap-2">
                        <h3 className="inline-flex items-center gap-1.5 text-xs font-bold text-[#1C2928]">
                          <span className="material-symbols-outlined text-base text-[#174B4A]" aria-hidden="true">
                            {group.icon}
                          </span>
                          <span>{group.label}</span>
                        </h3>
                        <span className="text-[11px] font-medium text-[#5B6E69]">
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
        <FieldError id="interests-error" code={fieldErrors.interests} />
      </fieldset>

      {/* 2. Transport */}
      <fieldset className="space-y-3 border-t border-[#DCE2DD]/70 pt-4" aria-describedby="transport-error">
        <legend className="inline-flex items-center gap-1.5 text-sm font-bold uppercase tracking-wide text-[#1C2928]">
          <span className="material-symbols-outlined text-base text-[#174B4A]" aria-hidden="true">
            directions_car
          </span>
          <span>2. Phương tiện ưa chuộng</span>
        </legend>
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
                <span className="material-symbols-outlined text-sm" aria-hidden="true">
                  {transportIcons[key]}
                </span>
                {optionLabel(transportLabels, key)}
              </button>
            );
          })}
        </div>
        <FieldError id="transport-error" code={fieldErrors.preferredTransportMode} />
      </fieldset>

      {/* 3. Pace */}
      <fieldset className="space-y-3 border-t border-[#DCE2DD]/70 pt-4" aria-describedby="pace-error">
        <legend className="inline-flex items-center gap-1.5 text-sm font-bold uppercase tracking-wide text-[#1C2928]">
          <span className="material-symbols-outlined text-base text-[#174B4A]" aria-hidden="true">
            speed
          </span>
          <span>3. Nhịp độ tham quan</span>
        </legend>
        <div className="flex flex-wrap gap-2">
          {options.travelPaces.map((key) => {
            const selected = draft.travelPace === key;
            return (
              <button
                type="button"
                key={key}
                aria-pressed={selected}
                disabled={submitting}
                onClick={() => selectPace(key)}
                className={`${chipBase} ${selected ? chipActive : chipIdle}`}
              >
                <span className="material-symbols-outlined text-sm" aria-hidden="true">
                  {paceIcons[key]}
                </span>
                {optionLabel(paceLabels, key)}
              </button>
            );
          })}
        </div>
        <FieldError id="pace-error" code={fieldErrors.travelPace} />
      </fieldset>

      {/* 4. Food */}
      <fieldset className="space-y-3 border-t border-[#DCE2DD]/70 pt-4" aria-describedby="food-error">
        <legend className="inline-flex items-center gap-1.5 text-sm font-bold uppercase tracking-wide text-[#1C2928]">
          <span className="material-symbols-outlined text-base text-[#174B4A]" aria-hidden="true">
            restaurant
          </span>
          <span>4. Chế độ ăn uống</span>
        </legend>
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
                {selected ? (
                  <span className="material-symbols-outlined text-sm" aria-hidden="true">
                    check
                  </span>
                ) : null}
                {optionLabel(foodLabels, key)}
              </button>
            );
          })}
        </div>
        <FieldError id="food-error" code={fieldErrors.foodPreferences} />
      </fieldset>

      {/* 5. Risk tolerance */}
      <fieldset className="space-y-3 border-t border-[#DCE2DD]/70 pt-4" aria-describedby="risk-hint risk-error">
        <legend className="inline-flex items-center gap-1.5 text-sm font-bold uppercase tracking-wide text-[#1C2928]">
          <span className="material-symbols-outlined text-base text-[#174B4A]" aria-hidden="true">
            shield
          </span>
          <span>5. Mức chấp nhận rủi ro</span>
        </legend>
        <p id="risk-hint" className="text-xs text-[#5B6E69]">
          Mức độ bạn sẵn sàng thử trải nghiệm mạo hiểm. Đây không phải mức nguy hiểm thực tế; cảnh báo an toàn luôn được
          ưu tiên.
        </p>
        <div className="flex flex-wrap gap-2">
          {options.riskTolerances.map((key) => {
            const selected = draft.riskTolerance === key;
            return (
              <button
                type="button"
                key={key}
                aria-pressed={selected}
                disabled={submitting}
                onClick={() => selectRisk(key)}
                className={`${chipBase} ${selected ? chipActive : chipIdle}`}
              >
                <span className="material-symbols-outlined text-sm" aria-hidden="true">
                  {riskIcons[key]}
                </span>
                {optionLabel(riskLabels, key)}
              </button>
            );
          })}
        </div>
        <FieldError id="risk-error" code={fieldErrors.riskTolerance} />
      </fieldset>

      {confirmingClear ? (
        <div role="alertdialog" aria-labelledby="clear-confirm-text" className="rounded-xl border border-[#F6DCAE] bg-[#FEF3E2] p-4">
          <p id="clear-confirm-text" className="text-xs font-semibold text-[#7C4A03]">
            {preferenceMessages.catalog.clearConfirm}
          </p>
          <div className="mt-3 flex gap-2">
            <button type="button" onClick={confirmClear} className={`${chipBase} ${chipActive}`}>
              Xác nhận xóa
            </button>
            <button type="button" onClick={() => setConfirmingClear(false)} className={`${chipBase} ${chipIdle}`}>
              Hủy
            </button>
          </div>
        </div>
      ) : null}

      <div className="flex flex-col-reverse gap-3 border-t border-[#DCE2DD] pt-4 sm:flex-row sm:items-center sm:justify-between">
        <button
          type="button"
          onClick={() => setConfirmingClear(true)}
          disabled={submitting}
          className="inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 rounded-xl border border-[#DCE2DD] bg-white px-4 py-2.5 text-xs font-semibold text-[#5B6E69] transition hover:bg-[#F7F5EF] hover:text-[#1C2928]"
        >
          <span className="material-symbols-outlined text-base" aria-hidden="true">
            restart_alt
          </span>
          Xóa tất cả sở thích
        </button>

        <div className="flex flex-wrap items-center justify-end gap-3">
          {dirty ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-[#FEF3E2] px-2.5 py-1 text-[11px] font-semibold text-[#9A5B04]">
              Có thay đổi chưa lưu
            </span>
          ) : null}
          <ActionButton
            type="submit"
            variant="primary"
            loading={submitting}
            className="!bg-[#174B4A] hover:!bg-[#103B39] sm:min-w-[170px]"
          >
            Lưu sở thích
          </ActionButton>
        </div>
      </div>
    </form>
  );
}
