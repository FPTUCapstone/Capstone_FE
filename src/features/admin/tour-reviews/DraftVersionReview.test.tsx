import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { DraftVersionReview } from './DraftVersionReview';
import { tourModerationEn } from './resources/en';

const copy = tourModerationEn.draftVersion;

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
}

type Handler = (init: RequestInit | undefined) => Response | Promise<Response>;

function mockBackend(routes: Record<string, Handler | Handler[]>) {
  const counters = new Map<string, number>();
  const mock = vi.fn(async (url: string, init?: RequestInit) => {
    const key = `${init?.method ?? 'GET'} ${url}`;
    const entry = routes[key];
    if (!entry) throw new Error(`Unexpected request: ${key}`);
    const index = counters.get(key) ?? 0;
    counters.set(key, index + 1);
    const handler = Array.isArray(entry) ? entry[Math.min(index, entry.length - 1)] : entry;
    return handler(init);
  });
  vi.stubGlobal('fetch', mock);
  return mock;
}

const draft = (overrides: Record<string, unknown> = {}) => ({
  id: 55,
  tourId: 42,
  status: 'PendingReview',
  categoryId: 3,
  title: 'Tour Bà Nà (bản nháp)',
  description: 'Mô tả cập nhật',
  basePrice: 1200000,
  durationDays: 1,
  inclusions: 'Xe đưa đón mới',
  exclusions: null,
  highlights: null,
  travellerRequirements: null,
  timeZoneId: 'Asia/Ho_Chi_Minh',
  destinationIds: [1, 2],
  destinationSummary: 'Đà Nẵng, Quảng Nam',
  cancellationPolicyTemplateId: 7,
  itineraryItems: [],
  schedules: [
    {
      scheduleId: 5,
      startAtUtc: '2026-11-20T01:30:00+00:00',
      endAtUtc: '2026-11-20T09:30:00+00:00',
      meetingPoint: null,
      totalCapacity: 8,
      minimumCapacity: 4,
      registrationDeadlineAtUtc: null,
      adultPrice: 1200000,
      childPrice: null,
      infantPrice: null,
    },
    { scheduleId: null, startAtUtc: '2026-12-01T01:00:00+00:00', endAtUtc: '2026-12-01T09:00:00+00:00', meetingPoint: null, totalCapacity: 10, minimumCapacity: 1, registrationDeadlineAtUtc: null, adultPrice: null, childPrice: null, infantPrice: null },
  ],
  createdAtUtc: '2026-11-20T00:00:00Z',
  updatedAtUtc: '2026-11-20T00:00:00Z',
  submittedAtUtc: '2026-11-20T00:00:00Z',
  reviewedAtUtc: null,
  rejectionReason: null,
  ...overrides,
});

const liveTour = (overrides: Record<string, unknown> = {}) => ({
  id: 42,
  title: 'Tour Bà Nà (đã duyệt)',
  destination: 'Đà Nẵng',
  description: 'Mô tả gốc',
  categoryId: 3,
  basePrice: 1000000,
  durationDays: 1,
  versionNo: 1,
  status: 'Approved',
  rejectionReason: null,
  inclusions: 'Xe đưa đón',
  exclusions: null,
  destinations: [{ destinationId: 1, name: 'Đà Nẵng' }, { destinationId: 2, name: 'Quảng Nam' }],
  cancellationPolicyTemplateId: 7,
  itineraryItems: [],
  departures: [
    { id: 5, startAtUtc: '2026-11-20T01:30:00+00:00', endAtUtc: '2026-11-20T09:30:00+00:00', meetingPoint: null, minimumCapacity: 4, totalCapacity: 12, reservedCapacity: 4, registrationDeadlineAtUtc: null, adultPrice: 1000000, childPrice: null, infantPrice: null, status: 'Scheduled' },
  ],
  timeZoneId: 'Asia/Ho_Chi_Minh',
  highlights: null,
  travellerRequirements: null,
  mediaCount: 0,
  hasPrimaryImage: false,
  canSubmitForReview: false,
  reviewBlockers: [],
  warnings: [],
  ...overrides,
});

const DETAIL_URL = 'GET /api/admin/tours/pending-changes/55';
const LIVE_URL = 'GET /api/admin/tours/42';
const APPROVE_URL = 'POST /api/admin/tours/pending-changes/55/approve';
const REJECT_URL = 'POST /api/admin/tours/pending-changes/55/reject';

beforeEach(() => {
  vi.stubEnv('NODE_ENV', 'production');
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe('DraftVersionReview (TM-82 §5.4)', () => {
  it('fetches the draft then the live tour, and renders a full field diff', async () => {
    mockBackend({ [DETAIL_URL]: () => json(draft()), [LIVE_URL]: () => json(liveTour()) });

    render(<DraftVersionReview pendingChangeId="55" onDecision={() => {}} />);

    await screen.findByRole('heading', { name: 'Tour Bà Nà (đã duyệt)', level: 1 });
    expect(screen.getByText('Tour Bà Nà (bản nháp)')).toBeTruthy(); // proposed title, in the diff row
    expect(screen.getAllByText('1,000,000 VND').length).toBeGreaterThan(0);
    expect(screen.getAllByText('1,200,000 VND').length).toBeGreaterThan(0);
    // Sidebar summary & tour context cards are rendered alongside the decision panel.
    expect(screen.getByRole('heading', { name: copy.summary.title })).toBeTruthy();
    expect(screen.getByRole('heading', { name: copy.context.title })).toBeTruthy();
  });

  it('filters proposed-changes rows to changed fields only when toggled', async () => {
    mockBackend({ [DETAIL_URL]: () => json(draft()), [LIVE_URL]: () => json(liveTour()) });

    render(<DraftVersionReview pendingChangeId="55" onDecision={() => {}} />);

    await screen.findByRole('heading', { name: copy.diffTitle });
    // All 11 fields visible initially (including unchanged Duration).
    expect(screen.getByText(copy.fields.durationDays)).toBeTruthy();

    // Toggle to changed-only (title, description, basePrice, inclusions = 4 changed fields).
    fireEvent.click(screen.getByRole('button', { name: copy.filterChangedOnly(4) }));
    expect(screen.queryByText(copy.fields.durationDays)).toBeNull();
    expect(screen.getByText(copy.fields.title)).toBeTruthy();
    expect(screen.getByText(copy.fields.description)).toBeTruthy();
  });

  // 2026-11-26 E2E finding (item 2.5): the diff was missing itinerary, category and
  // cancellation policy entirely — fixed to show every field per spec §9.2.
  it('shows itinerary, category, duration and cancellation-policy rows, not just title/price/destinations', async () => {
    mockBackend({
      [DETAIL_URL]: () => json(draft({
        categoryId: 5,
        durationDays: 2,
        cancellationPolicyTemplateId: 9,
        itineraryItems: [{ dayNo: 1, sequenceNo: 1, poiId: 11, plannedTime: '08:00:00', stayDurationMinutes: 60, notes: null }],
      })),
      [LIVE_URL]: () => json(liveTour({
        categoryId: 3,
        durationDays: 1,
        cancellationPolicyTemplateId: 7,
        itineraryItems: [],
      })),
    });

    render(<DraftVersionReview pendingChangeId="55" onDecision={() => {}} />);

    await screen.findByText(copy.schedulesTitle);
    expect(screen.getByText(copy.fields.category)).toBeTruthy();
    expect(screen.getByText(`${copy.categoryIdPrefix}3`)).toBeTruthy();
    expect(screen.getByText(`${copy.categoryIdPrefix}5`)).toBeTruthy();
    expect(screen.getByText(copy.fields.cancellationPolicy)).toBeTruthy();
    expect(screen.getByText(`${copy.policyIdPrefix}7`)).toBeTruthy();
    expect(screen.getByText(`${copy.policyIdPrefix}9`)).toBeTruthy();
    expect(screen.getByText(copy.fields.durationDays)).toBeTruthy();
    expect(screen.getByText(copy.itineraryTitle)).toBeTruthy();
    expect(screen.getByText(copy.newItineraryStopLabel)).toBeTruthy();
  });

  it('shows a matched schedule change and a new schedule separately', async () => {
    mockBackend({ [DETAIL_URL]: () => json(draft()), [LIVE_URL]: () => json(liveTour()) });

    render(<DraftVersionReview pendingChangeId="55" onDecision={() => {}} />);

    await screen.findByText(copy.schedulesTitle);
    expect(screen.getByText(copy.newScheduleLabel)).toBeTruthy();
    // Matched schedule: live capacity 12 struck through, proposed 8 highlighted.
    expect(screen.getByText('12')).toBeTruthy();
    expect(screen.getAllByText('8').length).toBeGreaterThan(0);
  });

  it('flags a live schedule missing from the proposal instead of silently dropping it', async () => {
    mockBackend({
      [DETAIL_URL]: () => json(draft({ schedules: [] })),
      [LIVE_URL]: () => json(liveTour()),
    });

    render(<DraftVersionReview pendingChangeId="55" onDecision={() => {}} />);

    expect(await screen.findByText(copy.scheduleInconsistencyWarning)).toBeTruthy();
  });

  it('shows a not-found state for a 404 pending-change-not-found response', async () => {
    mockBackend({ [DETAIL_URL]: () => json({ title: 'x', errorCode: 'operator_tour.pending_change_not_found' }, 404) });

    render(<DraftVersionReview pendingChangeId="55" onDecision={() => {}} />);

    expect(await screen.findByText(copy.notFoundTitle)).toBeTruthy();
  });

  it('approving calls the approve endpoint and reports success, not implying the tour itself changed status', async () => {
    const onDecision = vi.fn();
    mockBackend({
      [DETAIL_URL]: () => json(draft()),
      [LIVE_URL]: () => json(liveTour()),
      [APPROVE_URL]: () => json({ id: 55, tourId: 42, status: 'Applied', tourStatus: 'Approved', message: 'MSG144' }),
    });

    render(<DraftVersionReview pendingChangeId="55" onDecision={onDecision} />);
    await screen.findByText(copy.decision.approveButton);

    fireEvent.click(screen.getByRole('button', { name: copy.decision.approveButton }));
    fireEvent.click(await screen.findByRole('button', { name: tourModerationEn.approveDialog.confirm }));

    await waitFor(() => expect(screen.getByText(copy.decision.approvedResult)).toBeTruthy());
    expect(onDecision).toHaveBeenCalledWith('draftApproved');
    // The success copy must describe the draft version, never claim the live tour's own status changed.
    expect(copy.decision.approvedResult).not.toMatch(/tour (is|was) approved/i);
  });

  it('rejecting requires a non-empty reason before any request, then sends it', async () => {
    mockBackend({
      [DETAIL_URL]: () => json(draft()),
      [LIVE_URL]: () => json(liveTour()),
      [REJECT_URL]: () => json({ id: 55, tourId: 42, status: 'Rejected', tourStatus: 'Approved', message: 'MSG145' }),
    });

    render(<DraftVersionReview pendingChangeId="55" onDecision={() => {}} />);
    await screen.findByText(copy.decision.rejectButton);

    fireEvent.click(screen.getByRole('button', { name: copy.decision.rejectButton }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.submit(within(dialog).getByRole('textbox', { name: /reason/i }).closest('form')!);
    expect(within(dialog).getByRole('alert')).toBeTruthy(); // empty-reason error, no request sent yet

    fireEvent.change(within(dialog).getByRole('textbox', { name: /reason/i }), { target: { value: 'Thiếu ảnh chất lượng cao' } });
    fireEvent.submit(within(dialog).getByRole('textbox', { name: /reason/i }).closest('form')!);
    fireEvent.click(await screen.findByRole('button', { name: /reject tour post/i }));

    await waitFor(() => expect(screen.getByText(copy.decision.rejectedResult)).toBeTruthy());
  });

  it('a 409 stale-decision failure on approve is shown as "already decided", not a generic error', async () => {
    mockBackend({
      [DETAIL_URL]: () => json(draft()),
      [LIVE_URL]: () => json(liveTour()),
      [APPROVE_URL]: () => json({ title: 'Stale', errorCode: 'operator_tour.invalid_state' }, 409),
    });

    render(<DraftVersionReview pendingChangeId="55" onDecision={() => {}} />);
    await screen.findByText(copy.decision.approveButton);

    fireEvent.click(screen.getByRole('button', { name: copy.decision.approveButton }));
    fireEvent.click(await screen.findByRole('button', { name: tourModerationEn.approveDialog.confirm }));

    expect(await screen.findByText(copy.decision.staleDecision)).toBeTruthy();
  });

  it('keeps Staff on the review page with an inline error and enabled Reject when approve returns 409 schedule_has_active_bookings (A-08)', async () => {
    const onDecision = vi.fn();
    mockBackend({
      [DETAIL_URL]: () => json(draft()),
      [LIVE_URL]: () => json(liveTour()),
      [APPROVE_URL]: () =>
        json(
          {
            title: 'MSG143: Proposed capacity 8 is below active bookings (10).',
            errorCode: 'operator_tour.schedule_has_active_bookings',
          },
          409,
        ),
      [REJECT_URL]: () => json({ id: 55, tourId: 42, status: 'Rejected', tourStatus: 'Approved', message: 'MSG145' }),
    });

    render(<DraftVersionReview pendingChangeId="55" onDecision={onDecision} />);
    await screen.findByText(copy.decision.approveButton);

    fireEvent.click(screen.getByRole('button', { name: copy.decision.approveButton }));
    fireEvent.click(await screen.findByRole('button', { name: tourModerationEn.approveDialog.confirm }));

    expect(await screen.findByText('MSG143: Proposed capacity 8 is below active bookings (10).')).toBeTruthy();
    expect(screen.queryByText(copy.decision.staleDecision)).toBeNull();
    expect(onDecision).not.toHaveBeenCalled();

    // Reject stays enabled so Staff can reject the conflicting draft right away.
    const rejectBtn = screen.getByRole('button', { name: copy.decision.rejectButton }) as HTMLButtonElement;
    expect(rejectBtn.disabled).toBe(false);
    fireEvent.click(rejectBtn);
    const dialog = await screen.findByRole('dialog');
    fireEvent.change(within(dialog).getByRole('textbox', { name: /reason/i }), {
      target: { value: 'Proposed capacity is below confirmed bookings.' },
    });
    fireEvent.submit(within(dialog).getByRole('textbox', { name: /reason/i }).closest('form')!);
    fireEvent.click(await screen.findByRole('button', { name: /reject tour post/i }));

    await waitFor(() => expect(screen.getByText(copy.decision.rejectedResult)).toBeTruthy());
  });

  it('also handles a 409 MSG143 message inline even when errorCode is omitted (A-08)', async () => {
    const onDecision = vi.fn();
    mockBackend({
      [DETAIL_URL]: () => json(draft()),
      [LIVE_URL]: () => json(liveTour()),
      [APPROVE_URL]: () => json({ title: 'Cannot apply changes due to MSG143 active bookings conflict.' }, 409),
    });

    render(<DraftVersionReview pendingChangeId="55" onDecision={onDecision} />);
    await screen.findByText(copy.decision.approveButton);

    fireEvent.click(screen.getByRole('button', { name: copy.decision.approveButton }));
    fireEvent.click(await screen.findByRole('button', { name: tourModerationEn.approveDialog.confirm }));

    expect(await screen.findByText('Cannot apply changes due to MSG143 active bookings conflict.')).toBeTruthy();
    expect(onDecision).not.toHaveBeenCalled();
    expect((screen.getByRole('button', { name: copy.decision.rejectButton }) as HTMLButtonElement).disabled).toBe(false);
  });

  it('displays transportMode, full schedule term diffs, itinerary notes/transportModeToNext, and resolved POI names (A-08)', async () => {
    mockBackend({
      [DETAIL_URL]: () =>
        json(
          draft({
            transportMode: 'Motorbike',
            itineraryItems: [
              {
                dayNo: 1,
                sequenceNo: 1,
                poiId: 11,
                plannedTime: '08:00:00',
                stayDurationMinutes: 60,
                transportModeToNext: 'Walking',
                notes: 'Bring sunscreen',
              },
            ],
            schedules: [
              {
                scheduleId: 5,
                startAtUtc: '2026-11-20T01:30:00+00:00',
                endAtUtc: '2026-11-20T09:30:00+00:00',
                meetingPoint: 'Da Nang Airport Gate 2',
                totalCapacity: 12,
                minimumCapacity: 6,
                registrationDeadlineAtUtc: '2026-11-17T00:00:00+00:00',
                adultPrice: 1250000,
                childPrice: 750000,
                infantPrice: 150000,
              },
              {
                scheduleId: null,
                startAtUtc: '2026-12-01T01:00:00+00:00',
                endAtUtc: '2026-12-01T09:00:00+00:00',
                meetingPoint: 'Hotel Lobby',
                totalCapacity: 10,
                minimumCapacity: 2,
                registrationDeadlineAtUtc: '2026-11-29T00:00:00+00:00',
                adultPrice: 1300000,
                childPrice: 800000,
                infantPrice: 200000,
              },
            ],
          }),
        ),
      [LIVE_URL]: () =>
        json(
          liveTour({
            transportMode: 'Car',
            itineraryItems: [
              {
                dayNo: 1,
                sequenceNo: 1,
                poiId: 11,
                poiName: 'Bà Nà Hills',
                plannedTime: '08:00:00',
                stayDurationMinutes: 60,
                transportModeToNext: 'Car',
                notes: 'Meet at cable car station',
              },
            ],
            departures: [
              {
                id: 5,
                startAtUtc: '2026-11-20T01:30:00+00:00',
                endAtUtc: '2026-11-20T09:30:00+00:00',
                meetingPoint: 'Da Nang Airport Gate 1',
                minimumCapacity: 4,
                totalCapacity: 12,
                reservedCapacity: 4,
                registrationDeadlineAtUtc: '2026-11-18T00:00:00+00:00',
                adultPrice: 1000000,
                childPrice: 600000,
                infantPrice: 100000,
                status: 'Scheduled',
              },
            ],
          }),
        ),
    });

    render(<DraftVersionReview pendingChangeId="55" onDecision={() => {}} />);

    await screen.findByRole('heading', { name: copy.diffTitle });
    // Transport mode field diff
    expect(screen.getByText(copy.fields.transportMode)).toBeTruthy();
    expect(screen.getByText(copy.transportModes.Car)).toBeTruthy();
    expect(screen.getByText(copy.transportModes.Motorbike)).toBeTruthy();

    // Itinerary resolves POI name from liveTour instead of raw "POI #11", and displays transportModeToNext + notes
    expect(screen.getByText(/Bà Nà Hills · 08:00:00 · 60min · Next leg: Car \/ Tour bus · Notes: Meet at cable car station/)).toBeTruthy();
    expect(screen.getByText(/Bà Nà Hills · 08:00:00 · 60min · Next leg: Walking · Notes: Bring sunscreen/)).toBeTruthy();
    expect(screen.queryByText(/POI #11/)).toBeNull();

    // Matched schedule marks Modified even though totalCapacity and start/end stayed identical, and displays all term diffs
    expect(screen.getByText(copy.modifiedScheduleLabel)).toBeTruthy();
    expect(screen.getByText('Da Nang Airport Gate 1')).toBeTruthy();
    expect(screen.getByText('Da Nang Airport Gate 2')).toBeTruthy();
    expect(screen.getByText('1,250,000 VND')).toBeTruthy();
    expect(screen.getByText('600,000 VND')).toBeTruthy();
    expect(screen.getByText('750,000 VND')).toBeTruthy();
    expect(screen.getByText('100,000 VND')).toBeTruthy();
    expect(screen.getByText('150,000 VND')).toBeTruthy();
    expect(screen.getAllByText(new RegExp(copy.registrationDeadlineLabel)).length).toBeGreaterThan(0);

    // New schedule also displays its pricing, min capacity, and meeting point
    expect(screen.getByText('Hotel Lobby')).toBeTruthy();
    expect(screen.getByText('1,300,000 VND')).toBeTruthy();
    expect(screen.getByText('800,000 VND')).toBeTruthy();
    expect(screen.getByText('200,000 VND')).toBeTruthy();
  });
});
