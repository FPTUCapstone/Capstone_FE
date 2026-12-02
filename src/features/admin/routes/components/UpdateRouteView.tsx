'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { PageHeader } from '@/components/layout/PageHeader';
import { ActionButton } from '@/components/ui/ActionButton';
import { ConfirmationDialog } from '@/components/ui/ConfirmationDialog';
import { FeedbackAlert } from '@/components/ui/FeedbackAlert';
import { fieldClassName, TextField } from '@/components/ui/FormControls';
import { activateRoute, deactivateRoute, loadRoute, loadRouteOptions, RouteApiError, routeMessages, transportLabels, updateRoute, validateRoute } from '../services/route-api';
import type { CreateRouteInput, RouteDto, RouteFieldErrors, RouteOptions, RouteTransportMode } from '../services/route-api';
import { RouteMapPreview } from './RouteMapPreview';

type LoadedRoute = RouteDto & { concurrencyToken: string };
const draftOf = (route: RouteDto): CreateRouteInput => ({ fromPoiId: route.fromPoiId, toPoiId: route.toPoiId, distanceKm: route.distanceKm, estimatedDurationMinutes: route.estimatedDurationMinutes, transportMode: route.transportMode, routeNote: route.routeNote });
const sameDraft = (a: CreateRouteInput, b: CreateRouteInput) => a.fromPoiId === b.fromPoiId && a.toPoiId === b.toPoiId && a.distanceKm === b.distanceKm
  && a.estimatedDurationMinutes === b.estimatedDurationMinutes && a.transportMode === b.transportMode && (a.routeNote?.trim() || null) === (b.routeNote?.trim() || null);
const reloadCodes = new Set(['Routes.StaleVersion', 'Routes.AlreadyActive', 'Routes.AlreadyInactive']);
const asApiError = (error: unknown) => error instanceof RouteApiError ? error : new RouteApiError(0, routeMessages.MSG127);

export function UpdateRouteView({ routeId }: { routeId: number }) {
  const router = useRouter();
  const [route, setRoute] = useState<LoadedRoute | null>(null);
  const [options, setOptions] = useState<RouteOptions | null>(null);
  const [draft, setDraft] = useState<CreateRouteInput | null>(null);
  const [errors, setErrors] = useState<RouteFieldErrors>({});
  const [loadError, setLoadError] = useState<string | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [reload, setReload] = useState(0);
  const [notice, setNotice] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [stale, setStale] = useState(false);
  const [offerDeactivation, setOfferDeactivation] = useState(false);
  const [forbidden, setForbidden] = useState(false);
  const [busyAction, setBusyAction] = useState<'save' | 'activate' | 'deactivate' | null>(null);
  const [unauthorized, setUnauthorized] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const working = useRef(false);
  const mounted = useRef(false);
  const form = useRef<HTMLFormElement>(null);

  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    Promise.all([loadRoute(routeId, controller.signal), loadRouteOptions(controller.signal)]).then(([loaded, loadedOptions]) => {
      if (controller.signal.aborted) return;
      setRoute(loaded); setOptions(loadedOptions); setDraft(draftOf(loaded)); setLoadError(null); setNotFound(false);
    }, error => {
      if (controller.signal.aborted) return;
      const apiError = asApiError(error);
      if (apiError.status === 404) setNotFound(true);
      else if (apiError.status === 401) setUnauthorized(true);
      else setLoadError(apiError.message);
    });
    return () => controller.abort();
  }, [routeId, reload]);

  function startReload() {
    setRoute(null); setOptions(null); setDraft(null); setErrors({}); setNotice(null); setSaveError(null);
    setStale(false); setOfferDeactivation(false); setLoadError(null); setReload(value => value + 1);
  }

  function change<K extends keyof CreateRouteInput>(field: K, value: CreateRouteInput[K]) {
    setDraft(current => current && { ...current, [field]: value });
    setErrors(current => ({ ...current, [field]: undefined }));
    setSaveError(null); setNotice(null); setOfferDeactivation(false);
  }

  function fail(error: unknown) {
    const apiError = asApiError(error);
    setSaveError(apiError.message);
    if (apiError.errorCode && reloadCodes.has(apiError.errorCode)) setStale(true);
    if (apiError.status === 404) setNotFound(true);
    if (apiError.status === 401 || apiError.status === 403) setForbidden(true);
    setOfferDeactivation(apiError.errorCode === 'MSG141' && apiError.canDeactivate);
    return apiError;
  }

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (working.current || !route || !options || !draft || forbidden) return;
    const input = { ...draft, routeNote: draft.routeNote?.trim() || null };
    const fieldErrors = validateRoute(input);
    const activeIds = new Set(options.pois.map(poi => poi.id));
    let deactivationOffered = false;
    for (const field of ['fromPoiId', 'toPoiId'] as const) {
      const id = input[field];
      const unchanged = id === route[field];
      // A changed endpoint must be Active; an Active route may not keep an endpoint that is no longer Active.
      if (id && !activeIds.has(id) && (!unchanged || route.status === 'Active')) {
        fieldErrors[field] = routeMessages.MSG141;
        deactivationOffered ||= unchanged;
      }
    }
    setErrors(fieldErrors); setNotice(null); setSaveError(null); setOfferDeactivation(deactivationOffered);
    if (Object.keys(fieldErrors).length) { requestAnimationFrame(() => form.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus()); return; }
    working.current = true; setBusyAction('save');
    try {
      const saved = await updateRoute(routeId, { ...input, concurrencyToken: route.concurrencyToken });
      if (!mounted.current) return;
      setRoute(saved); setDraft(draftOf(saved)); setNotice(routeMessages.MSG140);
    } catch (error) {
      if (!mounted.current) return;
      const apiError = fail(error);
      const serverErrors: RouteFieldErrors = {};
      for (const [field, messages] of Object.entries(apiError.errors)) {
        const key = field.charAt(0).toLowerCase() + field.slice(1);
        if (key in draft && messages[0]) serverErrors[key as keyof CreateRouteInput] = messages[0];
      }
      if (apiError.errorCode === 'MSG141' && !Object.keys(serverErrors).length) serverErrors.toPoiId = routeMessages.MSG141;
      if (apiError.errorCode === 'MSG143' && !Object.keys(serverErrors).length) { serverErrors.distanceKm = routeMessages.MSG143; serverErrors.estimatedDurationMinutes = routeMessages.MSG143; }
      setErrors(serverErrors);
    } finally { working.current = false; if (mounted.current) setBusyAction(null); }
  }

  async function changeStatus(action: 'deactivate' | 'activate') {
    if (working.current || !route || forbidden) return;
    working.current = true; setBusyAction(action); setNotice(null); setSaveError(null); setOfferDeactivation(false);
    try {
      const saved = await (action === 'deactivate' ? deactivateRoute : activateRoute)(routeId, route.concurrencyToken);
      if (!mounted.current) return;
      setRoute(saved); setErrors({}); setNotice(routeMessages.MSG140);
    } catch (error) {
      if (mounted.current) fail(error);
    } finally { working.current = false; if (mounted.current) { setBusyAction(null); setConfirming(false); } }
  }

  const signIn = <Link href={`/admin/login?returnUrl=${encodeURIComponent(`/admin/routes/${routeId}/edit`)}`} className="underline">Sign in again</Link>;
  const header = <PageHeader backLink={{ href: '/admin/routes', label: 'Back to Routes List' }} title="Update Route" description="Correct a route or change whether itinerary planning and navigation use it." />;
  if (notFound) return <main className="mx-auto max-w-6xl space-y-6 pb-12 text-text-primary">{header}<FeedbackAlert tone="error">The route was not found.</FeedbackAlert></main>;
  if (unauthorized) return <main className="mx-auto max-w-6xl space-y-6 pb-12 text-text-primary">{header}<FeedbackAlert tone="error">{routeMessages.MSG126}</FeedbackAlert>{signIn}</main>;
  if (loadError) return <main className="mx-auto max-w-6xl space-y-6 pb-12 text-text-primary">{header}<div className="space-y-3"><FeedbackAlert tone="error">{loadError}</FeedbackAlert><ActionButton variant="outline" onClick={startReload}>Retry loading</ActionButton></div></main>;
  if (!route || !options || !draft) return <main className="mx-auto max-w-6xl space-y-6 pb-12 text-text-primary">{header}<p role="status">Loading route…</p></main>;

  const busy = busyAction !== null;
  // Status actions use the stored route, so they must not run while the form holds edits that were never saved.
  const dirty = !sameDraft(draft, draftOf(route));
  const known = new Set(options.pois.map(poi => poi.id));
  const choices = [...options.pois.map(poi => ({ id: poi.id, name: poi.name })),
    ...[{ id: route.fromPoiId, name: route.fromPoiName }, { id: route.toPoiId, name: route.toPoiName }].filter(poi => !known.has(poi.id)).map(poi => ({ id: poi.id, name: `${poi.name} (inactive)` }))];
  const from = options.pois.find(poi => poi.id === draft.fromPoiId);
  const to = options.pois.find(poi => poi.id === draft.toPoiId);
  const select = (field: 'fromPoiId' | 'toPoiId', label: string) => (
    <div>
      <label htmlFor={field} className="mb-2 block text-sm font-semibold">{label}</label>
      <select id={field} className={fieldClassName} value={draft[field] ?? ''} onChange={event => change(field, event.target.value ? Number(event.target.value) : null)} aria-invalid={Boolean(errors[field])} aria-describedby={errors[field] ? `${field}-error` : undefined} required>
        <option value="">Select a point of interest</option>
        {choices.map(poi => <option key={poi.id} value={poi.id}>{poi.name}</option>)}
      </select>
      {errors[field] && <p id={`${field}-error`} role="alert" className="mt-1 text-sm text-error">{errors[field]}</p>}
    </div>
  );

  return <main className="mx-auto max-w-6xl space-y-6 pb-12 text-text-primary">
    {header}
    {route.requiresReview && <FeedbackAlert tone="warning" title="Requires review"><p>{route.reviewFlagReason ?? 'One of the endpoints of this route was deactivated.'}</p></FeedbackAlert>}
    {notice && <FeedbackAlert tone="success">{notice}</FeedbackAlert>}
    {saveError && <FeedbackAlert tone="error">{saveError}</FeedbackAlert>}
    {stale && <div><ActionButton variant="outline" onClick={startReload}>Reload route</ActionButton></div>}
    {offerDeactivation && <p className="text-sm">You can deactivate this route instead; an Active route cannot keep an inactive endpoint.</p>}
    {forbidden ? signIn : <>
      <section aria-label="Route status" className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-surface p-4">
        <p className="text-sm">Status: <span className="font-semibold">{route.status}</span></p>
        {route.status === 'Active'
          ? <ActionButton type="button" variant="coral" disabled={busy || dirty} onClick={() => setConfirming(true)}>Deactivate Route</ActionButton>
          : <ActionButton type="button" variant="teal" disabled={busy || dirty} loading={busyAction === 'activate'} onClick={() => void changeStatus('activate')}>Activate Route</ActionButton>}
        {dirty && <p className="w-full text-sm text-text-secondary">Save or discard your changes before changing the route status.</p>}
      </section>
      <form ref={form} aria-label="Update Route" noValidate onSubmit={submit}>
        <fieldset disabled={busy} className="grid min-w-0 gap-6 lg:grid-cols-[1.1fr_1fr]">
          <div className="space-y-5 rounded-2xl border border-border bg-surface p-6">
            {select('fromPoiId', 'Origin Point of Interest')}
            {select('toPoiId', 'Destination Point of Interest')}
            <div className="grid gap-4 sm:grid-cols-2">
              <TextField id="distanceKm" label="Distance (km)" type="number" min="0.01" max="9999.99" step="0.01" required value={draft.distanceKm ?? ''} onChange={event => change('distanceKm', event.target.value === '' ? null : Number(event.target.value))} error={errors.distanceKm} />
              <TextField id="estimatedDurationMinutes" label="Estimated Travel Time (minutes)" type="number" min="1" max="2147483647" step="1" required value={draft.estimatedDurationMinutes ?? ''} onChange={event => change('estimatedDurationMinutes', event.target.value === '' ? null : Number(event.target.value))} error={errors.estimatedDurationMinutes} />
            </div>
            <div><label htmlFor="transportMode" className="mb-2 block text-sm font-semibold">Transport Mode</label>
              <select id="transportMode" className={fieldClassName} required value={draft.transportMode} onChange={event => change('transportMode', event.target.value as RouteTransportMode | '')} aria-invalid={Boolean(errors.transportMode)} aria-describedby={errors.transportMode ? 'transportMode-error' : undefined}>
                <option value="">Select transport mode</option>{options.transportModes.map(mode => <option key={mode} value={mode}>{transportLabels[mode]}</option>)}
              </select>{errors.transportMode && <p id="transportMode-error" role="alert" className="mt-1 text-sm text-error">{errors.transportMode}</p>}
            </div>
            <div><label htmlFor="routeNote" className="mb-2 block text-sm font-semibold">Route Note <span className="font-normal text-text-secondary">(optional)</span></label>
              <textarea id="routeNote" rows={4} maxLength={2000} className={fieldClassName} value={draft.routeNote ?? ''} onChange={event => change('routeNote', event.target.value)} aria-invalid={Boolean(errors.routeNote)} aria-describedby={errors.routeNote ? 'routeNote-error' : 'routeNote-help'} />
              <p id="routeNote-help" className="mt-1 text-xs text-text-secondary">Up to 2,000 characters.</p>{errors.routeNote && <p id="routeNote-error" role="alert" className="mt-1 text-sm text-error">{errors.routeNote}</p>}
            </div>
          </div>
          <section className="min-w-0 rounded-2xl border border-border bg-surface p-6" aria-label="Route Map Preview"><h2 className="text-lg font-semibold">Route Map Preview</h2><RouteMapPreview from={from} to={to} mode={draft.transportMode} /></section>
        </fieldset>
        <div className="mt-6 flex flex-wrap justify-end gap-3"><ActionButton type="button" variant="outline" disabled={busy} onClick={() => router.push('/admin/routes')}>Cancel</ActionButton><ActionButton type="submit" variant="admin" loading={busyAction === 'save'} disabled={busy}>{busyAction === 'save' ? 'Saving…' : 'Save Changes'}</ActionButton></div>
      </form>
    </>}
    {confirming && <ConfirmationDialog title="Deactivate this route?" pending={busyAction === 'deactivate'} onCancel={() => setConfirming(false)} onConfirm={() => void changeStatus('deactivate')} confirmLabel="Deactivate Route" cancelLabel="Cancel" pendingLabel="Deactivating…" variant="danger">
      Itinerary planning and navigation will stop using this route. Existing itineraries stay unchanged.
    </ConfirmationDialog>}
  </main>;
}
