'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { PageHeader } from '@/components/layout/PageHeader';
import { ROUTES } from '@/lib/routes';
import { BasicInfoSection } from '@/features/admin/create-poi/components/BasicInfoSection';
import { LocationSection } from '@/features/admin/create-poi/components/LocationSection';
import { VisitAttributesSection } from '@/features/admin/create-poi/components/VisitAttributesSection';
import { TagsSection } from '@/features/admin/create-poi/components/TagsSection';
import { OpeningHoursSection } from '@/features/admin/create-poi/components/OpeningHoursSection';
import { loadCatalogue, PoiApiError } from '@/features/admin/create-poi/services/poi-api';
import type { PoiCatalogue, PoiFormData, ValidationErrors } from '@/features/admin/create-poi/types/poi';
import { DeactivatePoiDialog } from '@/features/admin/catalogue/components/DeactivatePoiDialog';
import type { PoiManagementItem } from '@/features/admin/catalogue/types/poi-management';
import type { AdministrationRole } from '@/features/auth/session/authSession';
import {
  DuplicatePoiConfirmDialog,
  ReferenceImpactConfirmDialog,
} from './components/UpdatePoiConfirmDialogs';
import {
  detailToForm,
  mapUpdatePoiErrors,
  toUpdatePoiRequest,
  validateUpdateForm,
} from './services/update-poi-contract';
import {
  loadPoiDetail,
  submitPoiUpdate,
  UpdatePoiApiError,
  type ReferenceMismatchInfo,
} from './services/update-poi-api';
import type { AdminPoiDetail, UpdatePoiConfirmations } from './types/update-poi';

export interface UpdatePoiPageProps {
  poiId: string;
  role: AdministrationRole;
}

type LoadError =
  | { source: 'detail'; error: UpdatePoiApiError }
  | { source: 'catalogue'; error: UpdatePoiApiError | PoiApiError; message: string };

const NO_CONFIRMATIONS: UpdatePoiConfirmations = {
  confirmDuplicate: false,
  referenceSnapshotToken: null,
};

function toManagementItem(detail: AdminPoiDetail): PoiManagementItem {
  return {
    id: String(detail.id),
    name: detail.name,
    categoryId: detail.categoryId,
    categoryName: detail.categoryName,
    address: detail.address,
    latitude: detail.latitude,
    longitude: detail.longitude,
    status: detail.status,
    openingHours: detail.openingHours,
  };
}

export function UpdatePoiPage({ poiId, role }: UpdatePoiPageProps) {
  const [detail, setDetail] = useState<AdminPoiDetail | null>(null);
  const [catalogue, setCatalogue] = useState<PoiCatalogue | null>(null);
  const [formData, setFormData] = useState<PoiFormData | null>(null);
  const [errors, setErrors] = useState<ValidationErrors>({});
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<LoadError | null>(null);
  const [reloadTick, setReloadTick] = useState(0);

  const [submitting, setSubmitting] = useState(false);
  const [reloadingCatalogue, setReloadingCatalogue] = useState(false);
  const [submitFailure, setSubmitFailure] = useState<UpdatePoiApiError | null>(null);
  const [saveBanner, setSaveBanner] = useState<string | null>(null);
  const [confirmations, setConfirmations] = useState<UpdatePoiConfirmations>(NO_CONFIRMATIONS);
  const [duplicatePrompt, setDuplicatePrompt] = useState<{ existingPoiId?: number } | null>(null);
  const [referencePrompt, setReferencePrompt] = useState<ReferenceMismatchInfo | null>(null);

  const [deactivateOpen, setDeactivateOpen] = useState(false);
  const [deactivateNotice, setDeactivateNotice] = useState<string | null>(null);

  const inFlight = useRef(false);
  const feedbackRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;

    Promise.allSettled([
      loadPoiDetail(poiId, controller.signal),
      loadCatalogue(controller.signal),
    ]).then(([detailRes, catalogueRes]) => {
      if (!active || controller.signal.aborted) return;

      if (detailRes.status === 'rejected') {
        const err =
          detailRes.reason instanceof UpdatePoiApiError
            ? detailRes.reason
            : new UpdatePoiApiError('unavailable', 503);
        setDetail(null);
        setFormData(null);
        setLoadError({ source: 'detail', error: err });
        setLoading(false);
        return;
      }

      if (catalogueRes.status === 'rejected') {
        const reason = catalogueRes.reason;
        if (reason instanceof PoiApiError && reason.status === 401) {
          setDetail(null);
          setFormData(null);
          setLoadError({ source: 'detail', error: new UpdatePoiApiError('unauthenticated', 401) });
          setLoading(false);
          return;
        }
        if (reason instanceof PoiApiError && reason.status === 403) {
          setDetail(null);
          setFormData(null);
          setLoadError({ source: 'detail', error: new UpdatePoiApiError('forbidden', 403) });
          setLoading(false);
          return;
        }
        setDetail(null);
        setFormData(null);
        setLoadError({
          source: 'catalogue',
          error: reason instanceof PoiApiError ? reason : new UpdatePoiApiError('unavailable', 503),
          message: 'The POI catalogue could not be loaded. Retry before editing this point of interest.',
        });
        setLoading(false);
        return;
      }

      setDetail(detailRes.value);
      setCatalogue(catalogueRes.value);
      setFormData(detailToForm(detailRes.value));
      setErrors({});
      setSubmitFailure(null);
      setSaveBanner(null);
      setConfirmations(NO_CONFIRMATIONS);
      setDuplicatePrompt(null);
      setReferencePrompt(null);
      setLoadError(null);
      setLoading(false);
    });

    return () => {
      active = false;
      controller.abort();
    };
  }, [poiId, reloadTick]);

  const handleRetryLoad = () => {
    setLoading(true);
    setLoadError(null);
    setReloadTick((v) => v + 1);
  };

  const handleReloadCatalogueOnly = async () => {
    if (reloadingCatalogue || submitting) return;
    setReloadingCatalogue(true);
    try {
      const freshCatalogue = await loadCatalogue();
      setCatalogue(freshCatalogue);
      setSubmitFailure(null);
    } catch {
      setSubmitFailure(new UpdatePoiApiError('unavailable', 503));
    } finally {
      setReloadingCatalogue(false);
    }
  };

  const handleFieldChange = (field: keyof PoiFormData, value: unknown) => {
    if (inFlight.current) return;
    setFormData((prev) => (prev ? { ...prev, [field]: value } : prev));
    setErrors((prev) =>
      Object.fromEntries(
        Object.entries(prev).filter(([key]) => key !== field && !key.startsWith(`${field}.`)),
      ),
    );
    setConfirmations(NO_CONFIRMATIONS);
    setDuplicatePrompt(null);
    setReferencePrompt(null);
    setSaveBanner(null);
  };

  const handleReset = () => {
    if (!detail || inFlight.current) return;
    setFormData(detailToForm(detail));
    setErrors({});
    setSubmitFailure(null);
    setSaveBanner(null);
    setConfirmations(NO_CONFIRMATIONS);
    setDuplicatePrompt(null);
    setReferencePrompt(null);
  };

  const sendUpdate = async (nextConfirmations: UpdatePoiConfirmations) => {
    if (!detail || !formData || inFlight.current) return;
    inFlight.current = true;
    setSubmitting(true);
    setErrors({});
    setSubmitFailure(null);
    setSaveBanner(null);
    setDuplicatePrompt(null);
    setReferencePrompt(null);
    setConfirmations(nextConfirmations);

    try {
      const request = toUpdatePoiRequest(formData, detail.updatedAtUtc, nextConfirmations);
      const result = await submitPoiUpdate(poiId, request);
      setDetail(result.poi);
      setFormData(detailToForm(result.poi));
      setConfirmations(NO_CONFIRMATIONS);
      setSaveBanner(
        result.changedFields.length === 0
          ? 'No changes were detected. Point of interest remains up to date.'
          : result.message || 'Point of interest updated successfully.',
      );
      feedbackRef.current?.focus();
    } catch (error) {
      const apiError =
        error instanceof UpdatePoiApiError
          ? error
          : new UpdatePoiApiError('unconfirmed', 0);

      if (apiError.kind === 'duplicate') {
        setDuplicatePrompt({ existingPoiId: apiError.existingPoiId });
      } else if (apiError.kind === 'referenceMismatch' && apiError.references) {
        setReferencePrompt(apiError.references);
      } else {
        setSubmitFailure(apiError);
        if (apiError.kind === 'validation') {
          setErrors(mapUpdatePoiErrors(apiError.errors, formData));
        } else if (apiError.kind === 'inactive') {
          setDetail((prev) => (prev ? { ...prev, status: 'Inactive' } : prev));
        } else if (apiError.kind === 'categoryBlocked') {
          setFormData((prev) => (prev ? { ...prev, category_id: String(detail.categoryId) } : prev));
          setDetail((prev) =>
            prev
              ? {
                  ...prev,
                  commercialLinks: {
                    hasProviderLink: apiError.hasProviderLink ?? true,
                    commercialServiceCount:
                      apiError.commercialServiceCount ?? prev.commercialLinks.commercialServiceCount,
                  },
                }
              : prev,
          );
        }
        feedbackRef.current?.focus();
      }
    } finally {
      inFlight.current = false;
      setSubmitting(false);
    }
  };

  const handleSubmit = (event?: React.FormEvent) => {
    event?.preventDefault();
    if (!detail || !catalogue || !formData || detail.status === 'Inactive' || inFlight.current) return;

    const validation = validateUpdateForm(formData);
    if (!validation.category_id && !catalogue.categories.some((c) => c.id === Number(formData.category_id))) {
      validation.category_id = 'Select an available catalogue category.';
    }
    if (!validation.tags && formData.tags.some((id) => !catalogue.tags.some((tag) => tag.id === id))) {
      validation.tags = 'Remove unavailable tags and select from the current catalogue.';
    }

    if (Object.keys(validation).length > 0) {
      setErrors(validation);
      setSubmitFailure(null);
      feedbackRef.current?.focus();
      return;
    }

    // Carry any duplicate confirmation already given for this unedited draft; token comes only from 409 dialog.
    void sendUpdate({
      confirmDuplicate: confirmations.confirmDuplicate,
      referenceSnapshotToken: null,
    });
  };

  const isInactive = detail?.status === 'Inactive';
  const categoryLocked = Boolean(
    detail && (detail.commercialLinks.hasProviderLink || detail.commercialLinks.commercialServiceCount > 0),
  );
  const canDeactivate = role === 'Administrator' && Boolean(detail) && !isInactive;
  const formDisabled = isInactive || submitting;

  return (
    <div className="pb-16 text-[#1C2928]">
      <div className="mx-auto max-w-7xl">
        <PageHeader
          className="mb-6"
          eyebrow={
            <>
              <span className="material-symbols-outlined text-[14px]" aria-hidden="true">edit_location_alt</span>
              <span>Spatial Operations — UC-52</span>
            </>
          }
          title={detail ? `Update POI: ${detail.name}` : 'Update Point of Interest'}
          description="Modify catalog metadata, coordinates, tags, and operating hours for an existing Point of Interest."
          actions={
            <>
              <Link
                href={ROUTES.admin.pois}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#DCE2DD] bg-white px-3.5 py-2 text-xs font-bold text-[#1C2928] transition hover:bg-[#E8F0EA] hover:text-[#103B39]"
              >
                <span className="material-symbols-outlined text-[16px]" aria-hidden="true">arrow_back</span>
                <span>Back to Catalog</span>
              </Link>
              {canDeactivate ? (
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => setDeactivateOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2 text-xs font-bold text-red-700 transition hover:bg-red-100 disabled:opacity-50"
                >
                  <span className="material-symbols-outlined text-[16px]" aria-hidden="true">block</span>
                  <span>Deactivate</span>
                </button>
              ) : null}
            </>
          }
        />

        {deactivateNotice ? (
          <div role="status" className="mb-4 rounded-2xl border border-emerald-300 bg-emerald-50 p-4 text-sm text-emerald-900">
            {deactivateNotice}
          </div>
        ) : null}

        {loading ? (
          <div
            role="status"
            className="rounded-2xl border border-[#DCE2DD] bg-white p-6 text-sm text-[#53665D]"
          >
            Loading point of interest details...
          </div>
        ) : null}

        {!loading && loadError ? (
          <div
            role="alert"
            className="rounded-2xl border border-amber-300 bg-amber-50 p-5 text-sm text-amber-950"
          >
            <p className="font-semibold">
              {loadError.source === 'catalogue' ? loadError.message : loadError.error.message}
            </p>
            <div className="mt-3 flex flex-wrap items-center gap-3">
              {loadError.source === 'detail' && loadError.error.kind === 'unauthenticated' ? (
                <Link
                  href={ROUTES.admin.login}
                  className="inline-flex items-center rounded-xl bg-[#103B39] px-4 py-2 text-xs font-bold text-white transition hover:bg-[#174B4A]"
                >
                  Sign in
                </Link>
              ) : null}
              {loadError.source === 'catalogue' ||
              (loadError.source === 'detail' &&
                (loadError.error.kind === 'unavailable' || loadError.error.kind === 'unconfirmed')) ? (
                <button
                  type="button"
                  onClick={handleRetryLoad}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#103B39] px-4 py-2 text-xs font-bold text-white transition hover:bg-[#174B4A]"
                >
                  <span className="material-symbols-outlined text-[16px]" aria-hidden="true">refresh</span>
                  <span>Retry</span>
                </button>
              ) : null}
            </div>
          </div>
        ) : null}

        {!loading && !loadError && detail && catalogue && formData ? (
          <>
            <div ref={feedbackRef} tabIndex={-1} className="outline-none">
              {saveBanner ? (
                <div
                  role="status"
                  className="mb-4 rounded-2xl border border-emerald-300 bg-emerald-50 p-4 text-sm font-semibold text-emerald-900"
                >
                  {saveBanner}
                </div>
              ) : null}

              {submitFailure && submitFailure.kind !== 'validation' ? (
                <div
                  role="alert"
                  className="mb-4 rounded-2xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950"
                >
                  <p className="font-semibold">{submitFailure.message}</p>
                  <div className="mt-3 flex flex-wrap items-center gap-3">
                    {submitFailure.kind === 'unauthenticated' ? (
                      <Link
                        href={ROUTES.admin.login}
                        className="inline-flex items-center rounded-xl bg-[#103B39] px-4 py-2 text-xs font-bold text-white transition hover:bg-[#174B4A]"
                      >
                        Sign in
                      </Link>
                    ) : null}
                    {submitFailure.kind === 'stale' ? (
                      <button
                        type="button"
                        onClick={handleRetryLoad}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-[#103B39] px-4 py-2 text-xs font-bold text-white transition hover:bg-[#174B4A]"
                      >
                        <span className="material-symbols-outlined text-[16px]" aria-hidden="true">refresh</span>
                        <span>Load latest version</span>
                      </button>
                    ) : null}
                    {submitFailure.kind === 'referenceNotFound' ? (
                      <button
                        type="button"
                        disabled={reloadingCatalogue}
                        onClick={() => void handleReloadCatalogueOnly()}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-[#103B39] px-4 py-2 text-xs font-bold text-white transition hover:bg-[#174B4A] disabled:opacity-50"
                      >
                        <span className="material-symbols-outlined text-[16px]" aria-hidden="true">refresh</span>
                        <span>{reloadingCatalogue ? 'Reloading...' : 'Reload catalogue'}</span>
                      </button>
                    ) : null}
                  </div>
                </div>
              ) : null}

              {Object.keys(errors).length > 0 ? (
                <div
                  role="alert"
                  className="mb-4 rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-800"
                >
                  <p className="font-semibold">Please review the following fields:</p>
                  <ul className="mt-1 list-disc space-y-0.5 pl-5">
                    {Object.entries(errors).map(([key, message]) => (
                      <li key={key}>{message}</li>
                    ))}
                  </ul>
                </div>
              ) : null}
            </div>

            {isInactive ? (
              <div
                role="status"
                aria-label="Read-only notice"
                className="mb-4 rounded-2xl border border-slate-300 bg-slate-100 p-4 text-sm text-slate-800"
              >
                <p className="font-semibold">Read-only mode — Inactive POI</p>
                <p className="mt-1 text-xs text-slate-600">
                  This point of interest is inactive and cannot be edited.
                </p>
              </div>
            ) : null}

            {categoryLocked && !isInactive ? (
              <div
                role="note"
                className="mb-4 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-900"
              >
                Category cannot be changed because this point of interest has linked provider or commercial service records.
              </div>
            ) : null}

            <form onSubmit={handleSubmit} noValidate aria-busy={submitting}>
              <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
                <div className="space-y-6 lg:col-span-8">
                  <BasicInfoSection
                    formData={formData}
                    categories={catalogue.categories}
                    errors={errors}
                    onChange={handleFieldChange}
                    disabled={formDisabled}
                    categoryDisabled={categoryLocked}
                  />
                  <LocationSection
                    formData={formData}
                    errors={errors}
                    onChange={handleFieldChange}
                    disabled={formDisabled}
                    showMap={false}
                  />
                  <VisitAttributesSection
                    formData={formData}
                    errors={errors}
                    onChange={handleFieldChange}
                    disabled={formDisabled}
                  />
                  <TagsSection
                    formData={formData}
                    tags={catalogue.tags}
                    errors={errors}
                    onChange={handleFieldChange}
                    disabled={formDisabled}
                  />
                  <OpeningHoursSection
                    formData={formData}
                    errors={errors}
                    onChange={handleFieldChange}
                    disabled={formDisabled}
                  />
                </div>

                <div className="space-y-6 lg:col-span-4">
                  <div className="space-y-6 lg:sticky lg:top-24">
                    {!isInactive ? (
                      <section className="rounded-2xl border border-[#DCE2DD] bg-white p-6 shadow-xs">
                        <div className="mb-3 text-[10px] font-bold uppercase tracking-wider text-[#5B6E69]">
                          Operations
                        </div>
                        <div className="space-y-3">
                          <button
                            type="submit"
                            disabled={submitting}
                            className="flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#103B39] px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-[#174B4A] disabled:opacity-50"
                          >
                            <span className="material-symbols-outlined text-[20px]" aria-hidden="true">save</span>
                            <span>{submitting ? 'Saving Changes...' : 'Save Changes'}</span>
                          </button>
                          <button
                            type="button"
                            disabled={submitting}
                            onClick={handleReset}
                            className="min-h-11 w-full rounded-xl border border-[#DCE2DD] bg-[#F7F5EF] px-4 py-2.5 text-sm font-semibold text-[#1C2928] transition hover:bg-[#DCE2DD] disabled:opacity-50"
                          >
                            Reset Changes
                          </button>
                        </div>
                      </section>
                    ) : null}

                    <section
                      aria-label="Current references"
                      className="rounded-2xl border border-[#DCE2DD] bg-white p-6 shadow-xs"
                    >
                      <div className="mb-3 flex items-center justify-between border-b border-[#F7F5EF] pb-3">
                        <h2 className="text-sm font-bold text-[#1C2928]">Current References</h2>
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                            detail.status === 'Active'
                              ? 'border border-[#D0DFD6] bg-[#E8F0EA] text-[#174B4A]'
                              : 'border border-slate-200 bg-slate-100 text-slate-600'
                          }`}
                        >
                          {detail.status}
                        </span>
                      </div>
                      <ul className="space-y-2 text-xs text-[#1C2928]">
                        <li>Active itineraries: {detail.references.activeItinerariesCount}</li>
                        <li>Active routes: {detail.references.activeRoutesCount}</li>
                        <li>Open bookings: {detail.references.openCommercialBookingsCount}</li>
                      </ul>
                      <p className="mt-3 text-[11px] text-[#5B6E69]">
                        Changes to coordinates, opening hours, or category on a referenced POI require confirmation (MSG194).
                      </p>
                    </section>
                  </div>
                </div>
              </div>
            </form>

            {duplicatePrompt ? (
              <DuplicatePoiConfirmDialog
                existingPoiId={duplicatePrompt.existingPoiId}
                submitting={submitting}
                onCancel={() => setDuplicatePrompt(null)}
                onConfirm={() =>
                  void sendUpdate({
                    confirmDuplicate: true,
                    referenceSnapshotToken: confirmations.referenceSnapshotToken,
                  })
                }
              />
            ) : null}

            {referencePrompt ? (
              <ReferenceImpactConfirmDialog
                references={referencePrompt}
                submitting={submitting}
                onCancel={() => setReferencePrompt(null)}
                onConfirm={() =>
                  void sendUpdate({
                    confirmDuplicate: confirmations.confirmDuplicate,
                    referenceSnapshotToken: referencePrompt.referenceSnapshotToken,
                  })
                }
              />
            ) : null}

            {canDeactivate ? (
              <DeactivatePoiDialog
                poi={toManagementItem(detail)}
                isOpen={deactivateOpen}
                onClose={() => setDeactivateOpen(false)}
                onSuccess={(msg) => {
                  setDeactivateOpen(false);
                  setDeactivateNotice(msg);
                  handleRetryLoad();
                }}
              />
            ) : null}
          </>
        ) : null}
      </div>
    </div>
  );
}
