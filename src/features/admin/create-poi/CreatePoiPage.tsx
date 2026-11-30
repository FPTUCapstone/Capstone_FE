'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { PageHeader } from '@/components/layout/PageHeader';
import { ROUTES } from '@/lib/routes';
import type { CreatePoiRequest, PoiCatalogue, PoiFormData, PoiResponse, ValidationErrors } from './types/poi';
import { acceptablePoiPhotos, createEmptyPoiForm, isCommercialPoiCategory, mapPoiErrors, toCreatePoiRequest, validateCommercialReference, validatePoiForm, validatePoiPhotos } from './services/poi-contract';
import { createPoi, loadCatalogue, PoiApiError } from './services/poi-api';
import { BasicInfoSection } from './components/BasicInfoSection';
import { LocationSection } from './components/LocationSection';
import { VisitAttributesSection } from './components/VisitAttributesSection';
import { TagsSection } from './components/TagsSection';
import { OpeningHoursSection } from './components/OpeningHoursSection';
import { CreationSummaryCard } from './components/CreationSummaryCard';
import { PoiSummaryReadinessCard } from './components/PoiSummaryReadinessCard';
import { OperationsCard } from './components/OperationsCard';
import { TelemetryCard } from './components/TelemetryCard';
import { StickyActionBarMobile } from './components/StickyActionBarMobile';

export function CreatePoiPage() {
  const [formData, setFormData] = useState<PoiFormData>(createEmptyPoiForm);
  const [errors, setErrors] = useState<ValidationErrors>({});
  const [catalogue, setCatalogue] = useState<PoiCatalogue | null>(null);
  const [catalogueError, setCatalogueError] = useState<PoiApiError | null>(null);
  const [catalogueLoading, setCatalogueLoading] = useState(true);
  const [reloadCount, setReloadCount] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [failure, setFailure] = useState<PoiApiError | null>(null);
  const [created, setCreated] = useState<PoiResponse | null>(null);
  const [photos, setPhotos] = useState<File[]>([]);
  const [price, setPrice] = useState('');
  const [source, setSource] = useState('');
  const photoInput = useRef<HTMLInputElement>(null);
  const [duplicate, setDuplicate] = useState<{ id: number; request: CreatePoiRequest } | null>(null);
  const inFlight = useRef(false);
  const feedback = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const controller = new AbortController();
    loadCatalogue(controller.signal)
      .then((data) => {
        if (!controller.signal.aborted) {
          setCatalogue(data);
          setCatalogueError(null);
        }
      })
      .catch((error) => {
        if (!controller.signal.aborted) {
          setCatalogue(null);
          setCatalogueError(
            error instanceof PoiApiError
              ? error
              : new PoiApiError(0, 'The catalogue could not be loaded.'),
          );
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setCatalogueLoading(false);
      });
    return () => controller.abort();
  }, [reloadCount]);

  useEffect(() => {
    if (failure || created) feedback.current?.focus();
  }, [failure, created]);

  const reloadCatalogue = () => {
    setCatalogueLoading(true);
    setReloadCount((value) => value + 1);
  };

  const handleFieldChange = (field: keyof PoiFormData, value: unknown) => {
    if (inFlight.current) return;
    setFormData((previous) => ({ ...previous, [field]: value }));
    setErrors((previous) =>
      Object.fromEntries(
        Object.entries(previous).filter(
          ([key]) => key !== field && !key.startsWith(`${field}.`),
        ),
      ),
    );
    setDuplicate(null);
    setFailure(null);
    setCreated(null);
    if (field === 'category_id') {
      setPrice('');
      setSource('');
    }
  };

  const handleReset = () => {
    if (inFlight.current) return;
    setFormData(createEmptyPoiForm());
    setErrors({});
    setFailure(null);
    setDuplicate(null);
    setCreated(null);
    setPhotos([]);
    setPrice('');
    setSource('');
    if (photoInput.current) photoInput.current.value = '';
  };

  const authError = [catalogueError, failure].find(
    (error) => error?.status === 401 || error?.status === 403,
  );
  const busy = submitting;
  const saveDisabled =
    busy ||
    catalogueLoading ||
    !catalogue?.categories.length ||
    Boolean(authError) ||
    Boolean(created);

  const sendRequest = async (request: CreatePoiRequest) => {
    if (inFlight.current) return;
    inFlight.current = true;
    setSubmitting(true);
    setErrors({});
    setFailure(null);
    setDuplicate(null);
    try {
      setCreated(await (photos.length > 0 ? createPoi(request, photos) : createPoi(request)));
    } catch (error) {
      const apiError =
        error instanceof PoiApiError
          ? error
          : new PoiApiError(
              0,
              'The save could not be confirmed. Check the catalogue before trying again.',
            );
      setFailure(apiError);
      setErrors(mapPoiErrors(apiError.errors, formData));
      if (
        apiError.status === 409 &&
        apiError.errorCode === 'Poi.PossibleDuplicate' &&
        apiError.existingPoiId
      ) {
        setDuplicate({ id: apiError.existingPoiId, request });
      }
    } finally {
      inFlight.current = false;
      setSubmitting(false);
    }
  };

  const handleSubmit = (event?: React.FormEvent) => {
    event?.preventDefault();
    if (saveDisabled || inFlight.current) return;
    const validation = validatePoiForm(formData);
    if (!catalogue?.categories.some((category) => category.id === Number(formData.category_id))) {
      validation.category_id = 'Select an available catalogue category.';
    }
    if (formData.tags.some((id) => !catalogue?.tags.some((tag) => tag.id === id))) {
      validation.tags = 'Remove unavailable tags and select from the current catalogue.';
    }
    const photoError = validatePoiPhotos(photos);
    if (photoError) validation.photos = photoError;
    const commercialError = isCommercial ? validateCommercialReference(price, source) : null;
    if (commercialError) validation.commercial = commercialError;
    setErrors(validation);
    if (Object.keys(validation).length) {
      feedback.current?.focus();
      return;
    }
    const dto = toCreatePoiRequest(formData);
    if (isCommercial && price.trim()) {
      dto.estimatedVisitCost = Number(price);
      dto.commercialSourceUrl = source.trim();
    }
    void sendRequest(dto);
  };

  const isCommercial = isCommercialPoiCategory(catalogue?.categories.find((category) => category.id === Number(formData.category_id))?.name);
  const clearSupplementErrors = (field: 'photos' | 'commercial') => {
    setErrors((previous) => Object.fromEntries(Object.entries(previous).filter(([key]) => key !== field)));
    setFailure(null);
    setDuplicate(null);
  };
  const preview = Object.keys(validatePoiForm(formData)).length === 0 ? toCreatePoiRequest(formData) : null;

  return (
    <div className="pb-16 text-[#1C2928]">
      <div className="mx-auto max-w-7xl">
        <PageHeader
          className="mb-6"
          eyebrow={
            <>
              <span className="material-symbols-outlined text-[14px]" aria-hidden="true">add_location_alt</span>
              <span>Spatial Operations — UC-52</span>
            </>
          }
          title="Create Point of Interest"
          description="Register a tourist attraction, coordinates, and operating schedule in the TripMate catalogue."
          actions={
            <>
              <Link
                href={ROUTES.admin.pois}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#DCE2DD] bg-white px-3.5 py-2 text-xs font-bold text-[#1C2928] transition hover:bg-[#E8F0EA] hover:text-[#103B39]"
              >
                <span className="material-symbols-outlined text-[16px]" aria-hidden="true">arrow_back</span>
                <span>Back to Catalog</span>
              </Link>
              <button
                type="button"
                disabled={busy}
                onClick={handleReset}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#DCE2DD] bg-white px-3.5 py-2 text-xs font-bold text-[#5B6E69] transition hover:bg-[#F7F5EF] hover:text-[#1C2928] disabled:opacity-50"
              >
                <span>Discard</span>
              </button>
              <button
                type="button"
                disabled={saveDisabled || busy}
                onClick={() => handleSubmit()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#103B39] px-4 py-2 text-xs font-bold text-white shadow-xs transition hover:bg-[#174B4A] focus-visible:outline-2 focus-visible:outline-[#174B4A] disabled:opacity-50"
              >
                <span className="material-symbols-outlined text-[16px]" aria-hidden="true">save</span>
                <span>{busy ? 'Saving POI...' : 'Save POI'}</span>
              </button>
            </>
          }
        />

        {/* Catalogue Status Bar */}
        <div
          className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#DCE2DD] bg-white px-4 py-3 text-xs text-[#53665D]"
          role="status"
        >
          <div className="flex items-center gap-2">
            <span
              className={`h-2 w-2 rounded-full ${
                catalogueLoading
                  ? 'bg-amber-400 animate-pulse'
                  : catalogueError
                  ? 'bg-red-500'
                  : 'bg-emerald-500'
              }`}
              aria-hidden="true"
            />
            <span>
              {catalogueLoading
                ? 'Loading catalogue options...'
                : catalogueError
                ? catalogueError.message
                : catalogue?.categories.length
                ? `Catalogue loaded: ${catalogue.categories.length} categories, ${catalogue.tags.length} tags available.`
                : 'No POI categories are available. An administrator must configure categories first.'}
            </span>
          </div>
          <button
            type="button"
            disabled={catalogueLoading || busy}
            onClick={reloadCatalogue}
            className="inline-flex items-center gap-1 rounded-lg border border-[#DCE2DD] bg-[#F7F5EF] px-2.5 py-1 text-xs font-semibold text-[#1C2928] hover:bg-[#F7F5EF] transition disabled:opacity-50"
          >
            <span className="material-symbols-outlined text-[14px]">refresh</span>
            <span>Reload</span>
          </button>
        </div>

        {/* Feedback / Alert Banners */}
        <div ref={feedback} tabIndex={-1} className="outline-none">
          {authError ? (
            <div role="alert" className="mb-4 rounded-2xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">
              <p>
                {authError.message}{' '}
                <Link href={ROUTES.admin.login} className="font-semibold underline">
                  Sign in
                </Link>
              </p>
            </div>
          ) : null}

          {failure && !authError ? (
            <div role="alert" className="mb-4 rounded-2xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">
              <p className="font-semibold">{failure.message}</p>
              {duplicate ? (
                <div className="mt-3">
                  <p>Existing POI ID: #{duplicate.id}. Create another POI with the same name and location?</p>
                  <div className="mt-2 flex flex-wrap gap-3">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void sendRequest({ ...duplicate.request, confirmDuplicate: true })}
                      className="min-h-11 rounded-xl bg-[#174B4A] px-4 text-xs font-bold text-white shadow-xs hover:bg-[#103B39] transition"
                    >
                      Confirm duplicate and create
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setDuplicate(null);
                        setFailure(null);
                      }}
                      className="min-h-11 rounded-xl border border-[#DCE2DD] bg-white px-4 text-xs font-semibold text-[#1C2928] hover:bg-[#F7F5EF] transition"
                    >
                      Review form
                    </button>
                  </div>
                </div>
              ) : null}
            </div>
          ) : null}

          {Object.keys(errors).length ? (
            <div role="alert" className="mb-4 rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
              <p className="font-semibold">Please review the following fields:</p>
              <ul className="mt-1 list-disc pl-5 space-y-0.5">
                {Object.entries(errors).map(([key, message]) => (
                  <li key={key}>{message}</li>
                ))}
              </ul>
            </div>
          ) : null}

          {created ? (
            <div role="status" className="mb-4 rounded-2xl border border-emerald-300 bg-emerald-50 p-4 text-sm text-emerald-900">
              <p className="font-semibold">Point of Interest Created Successfully! ID: #{created.id}</p>
              <p className="mt-1 text-xs text-emerald-800">
                {created.name} has been registered with status: {created.status}.
              </p>
              <button
                type="button"
                onClick={handleReset}
                className="mt-3 inline-flex items-center gap-1.5 rounded-xl bg-[#174B4A] px-4 py-2 text-xs font-bold text-white shadow-xs hover:bg-[#103B39] transition"
              >
                <span className="material-symbols-outlined text-[16px]">add</span>
                <span>Create Another POI</span>
              </button>
            </div>
          ) : null}
        </div>

        {/* POI Form Structure */}
        <form onSubmit={handleSubmit} noValidate aria-busy={submitting}>
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            {/* Main Form Column (8 cols) */}
            <div className="space-y-6 lg:col-span-8">
              <BasicInfoSection
                formData={formData}
                categories={catalogue?.categories ?? []}
                errors={errors}
                onChange={handleFieldChange}
                disabled={busy || catalogueLoading}
              />
              <section className="space-y-4 rounded-2xl border border-border bg-white p-5">
                <div>
                  <label htmlFor="poi-photos" className="block text-sm font-bold">POI photos</label>
                  <p id="poi-photo-limit" className="text-sm text-text-secondary">Up to four JPG, PNG or WebP files, 4 MB combined.</p>
                  <input id="poi-photos" ref={photoInput} type="file" multiple
                    accept={acceptablePoiPhotos} aria-describedby="poi-photo-limit"
                    disabled={busy || Boolean(created)} className="mt-2 block w-full text-sm"
                    onChange={(event) => {
                      setPhotos(Array.from(event.target.files ?? []));
                      clearSupplementErrors('photos');
                    }}
                  />
                  {photos.length > 0 && (
                    <button type="button" className="mt-2 min-h-11 text-sm font-semibold text-primary underline" disabled={busy || Boolean(created)} onClick={() => {
                      setPhotos([]);
                      if (photoInput.current) photoInput.current.value = '';
                      clearSupplementErrors('photos');
                    }}>Clear selected photos</button>
                  )}
                </div>
                {isCommercial && (
                  <fieldset className="grid gap-3 sm:grid-cols-2" disabled={busy || Boolean(created)}>
                    <legend className="mb-2 text-sm font-bold">Commercial reference</legend>
                    <div>
                      <label htmlFor="poi-reference-price" className="block text-sm">Estimated visit cost (VND)</label>
                      <input id="poi-reference-price" type="number" min={0} step={1} value={price}
                        onChange={(event) => { setPrice(event.target.value); clearSupplementErrors('commercial'); }}
                        className="mt-1 min-h-11 w-full rounded-xl border border-border px-3"
                      />
                    </div>
                    <div>
                      <label htmlFor="poi-commercial-source" className="block text-sm">Cost source URL</label>
                      <input id="poi-commercial-source" type="url" maxLength={500} value={source}
                        onChange={(event) => { setSource(event.target.value); clearSupplementErrors('commercial'); }}
                        className="mt-1 min-h-11 w-full rounded-xl border border-border px-3"
                      />
                    </div>
                  </fieldset>
                )}
              </section>
              <LocationSection
                formData={formData}
                errors={errors}
                onChange={handleFieldChange}
                disabled={busy}
              />
              <VisitAttributesSection
                formData={formData}
                errors={errors}
                onChange={handleFieldChange}
                disabled={busy}
              />
              <TagsSection
                formData={formData}
                tags={catalogue?.tags ?? []}
                errors={errors}
                onChange={handleFieldChange}
                disabled={busy || catalogueLoading}
              />
              <OpeningHoursSection
                formData={formData}
                errors={errors}
                onChange={handleFieldChange}
                disabled={busy}
              />

              {/* Mobile Only: Summary Card */}
              <div className="lg:hidden">
                <CreationSummaryCard />
              </div>
            </div>

            {/* Desktop Sticky Rail (4 cols) */}
            <div className="hidden lg:block space-y-6 lg:col-span-4">
              <div className="space-y-6 lg:sticky lg:top-24">
                <PoiSummaryReadinessCard formData={formData} />
                <OperationsCard
                  onSave={handleSubmit}
                  onCancel={handleReset}
                  submitting={busy}
                  saveDisabled={saveDisabled}
                />
                <TelemetryCard payload={preview} />
              </div>
            </div>
          </div>
        </form>
      </div>

      {/* Sticky Action Bar for Mobile Viewports */}
      <StickyActionBarMobile
        onSubmit={handleSubmit}
        onReset={handleReset}
        submitting={busy}
        disabled={saveDisabled}
        errorCount={Object.keys(errors).length}
      />
    </div>
  );
}
