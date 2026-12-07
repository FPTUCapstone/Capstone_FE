import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { tourModerationEn } from './resources/en';
import { rememberApprovalOutcome } from './services/approvalFeedback';
import { TourReview } from './TourReview';
import { TourReviewQueue } from './TourReviewQueue';
import { formatDisplayDate, formatDisplayDateTime, formatVnd } from './utils/format';

const navigation = vi.hoisted(() => ({
  params: new URLSearchParams(),
  push: vi.fn(),
  replace: vi.fn(),
}));

vi.mock('next/navigation', () => ({
  useSearchParams: () => navigation.params,
  useRouter: () => ({ push: navigation.push, replace: navigation.replace, back: vi.fn() }),
}));

type Handler = (init: RequestInit | undefined) => Response | Promise<Response>;

const copy = tourModerationEn;

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
}

/** Routes fetch by "METHOD url"; anything unregistered fails the test loudly. */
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

const detail = () => ({
  tourId: 12,
  tourName: 'Hoi An lantern night',
  operatorName: 'Sunrise Travel',
  location: 'Hoi An',
  category: null,
  submittedAtUtc: '2026-11-10T08:00:00+00:00',
  durationDays: 2,
  priceVnd: 1500000,
  nextDepartureAtUtc: '2026-11-20T01:00:00+00:00',
  nextDepartureCapacity: 8,
  imageCount: 2,
  overview: 'A relaxed food tour.',
  highlights: 'Lantern boat ride',
  includedServices: ['Breakfast', 'Guide'],
  excludedServices: ['Personal spending'],
  travellerRequirements: null,
  cancellationPolicy: [
    { daysBeforeDeparture: 30, feePercent: 0 },
    { daysBeforeDeparture: 0, feePercent: 100 },
  ],
  schedules: [
    {
      startAtUtc: '2026-11-20T01:00:00+00:00',
      endAtUtc: '2026-11-21T01:00:00+00:00',
      meetingPoint: 'Hoi An Gate',
      capacity: 8,
      adultPrice: 1500000,
      childPrice: 900000,
      infantPrice: null,
    },
  ],
  itinerary: [{ dayNo: 1, sequenceNo: 1, poiName: 'Ancient Town', plannedTime: '08:30:00', stayMinutes: 90, notes: 'Local guide' }],
  images: [{ url: 'https://res.cloudinary.com/x/a.webp', altText: 'Lantern street at night', caption: null, isPrimary: true }],
});

const REVIEW_URL = 'GET /api/admin/tours/12/review';
const APPROVE_URL = 'POST /api/admin/tours/12/approve';
const REJECT_URL = 'POST /api/admin/tours/12/reject';

beforeEach(() => {
  navigation.params = new URLSearchParams();
  navigation.push.mockReset();
  navigation.replace.mockReset();
  vi.stubEnv('NODE_ENV', 'production');
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

/** One row of the TM-82 combined moderation queue (GET /api/v1/admin/tours/moderation-queue). */
const moderationQueueItem = (id: number, title: string, kind: 'NewSubmission' | 'DraftVersion' = 'NewSubmission', extra: Record<string, unknown> = {}) => ({
  id,
  tourId: kind === 'DraftVersion' ? 42 : id,
  kind,
  operatorUserId: 101,
  title,
  status: kind === 'DraftVersion' ? 'PendingReview' : 'Pending',
  submittedAtUtc: '2026-11-10T08:00:00+00:00',
  ...extra,
});

const moderationPage = (items: unknown[], totalCount = items.length, pageNumber = 1) => ({
  items,
  totalCount,
  page: pageNumber,
  pageSize: 20,
});

describe('Pending queue backed by the backend (Screen #13 / TM-82 §5.6 combined queue)', () => {
  it('renders both kinds, the total, the page indicator and context-preserving links', async () => {
    const departure = '2026-12-02T01:00:00+00:00';
    const newSubmission = moderationQueueItem(12, 'Hoi An lantern night', 'NewSubmission', {
      operatorName: 'Sunrise Travel', location: 'Hoi An', nextDepartureAtUtc: departure, priceVnd: 1500000,
    });
    const draftVersion = moderationQueueItem(55, 'Tour Bà Nà (draft)', 'DraftVersion', {
      operatorName: 'Da Nang Travel', location: 'Bà Nà', nextDepartureAtUtc: departure, priceVnd: 2500000,
    });
    mockBackend({
      'GET /api/admin/tours/moderation-queue': () =>
        json(moderationPage([newSubmission, draftVersion], 25, 1)),
    });

    render(<TourReviewQueue />);

    const list = await screen.findByRole('list', { name: copy.queue.listLabel });
    const rows = within(list).getAllByRole('listitem');
    expect(rows).toHaveLength(2);
    for (const [index, item, operator, location, price] of [
      [0, newSubmission, 'Sunrise Travel', 'Hoi An', 1500000],
      [1, draftVersion, 'Da Nang Travel', 'Bà Nà', 2500000],
    ] as const) {
      expect(Array.from(rows[index].children, (cell) => cell.textContent)).toEqual([
        expect.stringContaining(item.title),
        expect.stringContaining(operator),
        expect.stringContaining(formatDisplayDateTime(item.submittedAtUtc)),
        expect.stringContaining(formatDisplayDate(departure)),
        expect.stringContaining(formatVnd(price)),
        expect.stringContaining(copy.queue.viewDetails),
      ]);
      expect(within(rows[index]).getByText(location)).toBeTruthy();
    }
    expect(within(rows[0]).getByRole('link').getAttribute('href')).toBe('/admin/tours/reviews/12');
    expect(within(rows[1]).getByText('Tour Bà Nà (draft)')).toBeTruthy();
    expect(within(rows[1]).getByText(copy.queue.draftVersionLabel)).toBeTruthy();
    expect(within(rows[1]).getByRole('link').getAttribute('href')).toBe('/admin/tours/reviews/55?kind=draft-change');
    expect(screen.getByText(copy.queue.totalCount(25))).toBeTruthy();
    expect(screen.getByText(copy.pagination.pageOf(1, 2))).toBeTruthy();
    expect(screen.getByRole('link', { name: copy.pagination.next }).getAttribute('href')).toBe('/admin/tours/reviews?page=2');
    expect(screen.queryByText(copy.demoBanner.body)).toBeNull();
  });

  it('shows "Not available" for a row that has no submission time instead of a made-up date', async () => {
    mockBackend({
      'GET /api/admin/tours/moderation-queue': () => json(moderationPage([moderationQueueItem(12, 'Legacy tour', 'NewSubmission', { submittedAtUtc: null })])),
    });

    render(<TourReviewQueue />);

    const row = (await screen.findAllByRole('listitem'))[0];
    expect(within(row.children[2] as HTMLElement).getByText(copy.format.unavailable)).toBeTruthy();
    expect(within(row.children[3] as HTMLElement).getByText(copy.live.noDeparture)).toBeTruthy();
  });

  it('applies and clears search explicitly, resets the page, and preserves the keyword on links', async () => {
    navigation.params = new URLSearchParams('page=2');
    const fetchMock = mockBackend({
      'GET /api/admin/tours/moderation-queue?page=2': () => json(moderationPage([moderationQueueItem(12, 'A')], 35, 2)),
      'GET /api/admin/tours/moderation-queue?keyword=H%E1%BB%99i+An': () =>
        json(moderationPage([moderationQueueItem(55, 'Hội An draft', 'DraftVersion')], 25)),
    });
    const { rerender } = render(<TourReviewQueue />);
    await screen.findByText('A');
    const searchBox = screen.getByRole('searchbox', { name: copy.queue.searchLabel });
    fireEvent.change(searchBox, { target: { value: '  Hội An  ' } });
    expect(navigation.push).not.toHaveBeenCalled();
    expect(fetchMock).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: copy.queue.searchButton }));
    expect(navigation.push).toHaveBeenLastCalledWith('/admin/tours/reviews?q=H%E1%BB%99i+An');
    navigation.params = new URLSearchParams('q=H%E1%BB%99i+An');
    rerender(<TourReviewQueue />);

    const row = await screen.findByRole('listitem');
    expect(within(row).getByRole('link').getAttribute('href')).toBe('/admin/tours/reviews/55?q=H%E1%BB%99i+An&kind=draft-change');
    expect(screen.getByRole('link', { name: copy.pagination.next }).getAttribute('href')).toBe('/admin/tours/reviews?page=2&q=H%E1%BB%99i+An');
    expect(fetchMock).toHaveBeenCalledTimes(2);

    fireEvent.click(screen.getByRole('button', { name: copy.queue.resetButton }));
    expect(navigation.push).toHaveBeenLastCalledWith('/admin/tours/reviews');
  });

  it('sends only the applied page to the backend (no keyword)', async () => {
    navigation.params = new URLSearchParams('page=2');
    const fetchMock = mockBackend({ 'GET /api/admin/tours/moderation-queue?page=2': () => json(moderationPage([], 0, 2)) });

    render(<TourReviewQueue />);

    expect(await screen.findByText(copy.queue.emptyTitle)).toBeTruthy();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('explains a forbidden response without offering a pointless retry', async () => {
    mockBackend({ 'GET /api/admin/tours/moderation-queue': () => json({ title: 'no' }, 403) });

    render(<TourReviewQueue />);

    expect((await screen.findByRole('alert')).textContent).toContain(copy.live.forbiddenTitle);
    expect(screen.queryByRole('button', { name: copy.live.retry })).toBeNull();
  });

  it('sends the reviewer back to sign-in when the session has ended', async () => {
    mockBackend({ 'GET /api/admin/tours/moderation-queue': () => json({ title: 'expired' }, 401) });

    render(<TourReviewQueue />);

    await waitFor(() =>
      expect(navigation.replace).toHaveBeenCalledWith(expect.stringContaining('/admin/login?returnUrl=')),
    );
    expect(screen.queryByRole('list', { name: copy.queue.listLabel })).toBeNull();
  });

  it('shows a retryable error on a temporary failure and recovers', async () => {
    mockBackend({
      'GET /api/admin/tours/moderation-queue': [() => json({ title: 'down' }, 503), () => json(moderationPage([moderationQueueItem(12, 'Recovered tour')]))],
    });

    render(<TourReviewQueue />);

    expect((await screen.findByRole('alert')).textContent).toContain(copy.live.unavailableTitle);
    fireEvent.click(screen.getByRole('button', { name: copy.live.retry }));
    expect(await screen.findByText('Recovered tour')).toBeTruthy();
  });

  it('refuses to render a malformed backend payload', async () => {
    mockBackend({ 'GET /api/admin/tours/moderation-queue': () => json({ items: [{ id: 'x' }], totalCount: 1 }) });

    render(<TourReviewQueue />);

    expect((await screen.findByRole('alert')).textContent).toContain(copy.live.unavailableTitle);
    expect(screen.queryByRole('list', { name: copy.queue.listLabel })).toBeNull();
  });
});

describe('Review detail backed by the backend (Screen #14)', () => {
  it('renders every checklist input: images, price, policy, schedule and itinerary', async () => {
    mockBackend({ [REVIEW_URL]: () => json(detail()) });

    render(<TourReview id="12" />);

    expect(await screen.findByRole('heading', { name: 'Hoi An lantern night', level: 1 })).toBeTruthy();
    expect(screen.getByRole('img', { name: 'Lantern street at night' }).getAttribute('src')).toBe('https://res.cloudinary.com/x/a.webp');
    expect(screen.getByText('A relaxed food tour.')).toBeTruthy();
    expect(screen.getByText(copy.detailLive.cancellationRule(30, 0))).toBeTruthy();
    expect(screen.getByText(copy.detailLive.cancellationRule(0, 100))).toBeTruthy();
    expect(screen.getByText(/Điểm tập trung: Hoi An Gate/)).toBeTruthy();
    expect(screen.getByText(/Day 1 · Ancient Town/)).toBeTruthy();
    expect(screen.getByText('08:30')).toBeTruthy();
    expect(screen.getByText('Breakfast')).toBeTruthy();
    // Backend does not store languages, so the label must not be invented.
    expect(screen.queryByText(copy.detail.languagesLabel)).toBeNull();
    expect(screen.queryByText(copy.demoBanner.body)).toBeNull();
    expect(screen.getAllByRole('checkbox')).toHaveLength(5);
  });

  it.each([
    [404, copy.detail.notFoundTitle],
    [409, copy.live.alreadyDecidedTitle],
    [403, copy.live.forbiddenTitle],
  ])('handles HTTP %i', async (status, title) => {
    mockBackend({ [REVIEW_URL]: () => json({ title: 'x' }, status) });

    render(<TourReview id="12" />);

    expect(await screen.findByText(title)).toBeTruthy();
    expect(screen.queryByRole('button', { name: copy.decision.approveButton })).toBeNull();
  });

  it('does not call the backend for a malformed id', async () => {
    const fetchMock = mockBackend({});

    render(<TourReview id="../etc" />);

    expect((await screen.findByRole('alert')).textContent).toContain(copy.live.invalidTitle);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe('Live decisions', () => {
  const checkAll = () => {
    for (const box of screen.getAllByRole('checkbox')) fireEvent.click(box);
  };

  async function openDetail(routes: Record<string, Handler | Handler[]> = {}) {
    const fetchMock = mockBackend({ [REVIEW_URL]: () => json(detail()), ...routes });
    render(<TourReview id="12" />);
    await screen.findByRole('heading', { name: 'Hoi An lantern night', level: 1 });
    return fetchMock;
  }

  const postsTo = (fetchMock: ReturnType<typeof mockBackend>, url: string) =>
    fetchMock.mock.calls.filter(([u, init]) => `${init?.method ?? 'GET'} ${u}` === url);

  it('blocks approval until every criterion passes and sends nothing', async () => {
    const fetchMock = await openDetail();

    fireEvent.click(screen.getByRole('button', { name: copy.decision.approveButton }));

    expect(screen.getByRole('alert').textContent).toContain(copy.decision.checklistIncomplete);
    expect(postsTo(fetchMock, APPROVE_URL)).toHaveLength(0);
  });

  it('approves with the checklist and note, then reports the recorded decision honestly', async () => {
    navigation.params = new URLSearchParams('page=2&q=lantern');
    const fetchMock = await openDetail({ [APPROVE_URL]: () => json({ tourId: 12, status: 'Approved' }) });

    checkAll();
    fireEvent.change(screen.getByLabelText(copy.decision.noteLabel), { target: { value: 'Verified photos' } });
    fireEvent.click(screen.getByRole('button', { name: copy.decision.approveButton }));
    const dialog = screen.getByRole('dialog', { name: copy.approveDialog.title });
    expect(dialog.textContent).toContain(copy.decisionLive.approveDescription);
    fireEvent.click(within(dialog).getByRole('button', { name: copy.approveDialog.confirm }));

    expect(await screen.findByText(copy.decisionLive.approvedResult)).toBeTruthy();
    expect(navigation.replace).toHaveBeenCalledWith(expect.stringMatching(/^\/admin\/tours\/reviews\?q=lantern&decision=/));
    const calls = postsTo(fetchMock, APPROVE_URL);
    expect(calls).toHaveLength(1);
    expect(JSON.parse(calls[0][1]!.body as string)).toEqual({
      checklist: {
        contentCompleteness: true,
        imageAppropriateness: true,
        pricePlausibility: true,
        policyCompliance: true,
        itineraryFeasibility: true,
      },
      note: 'Verified photos',
    });
    expect(screen.getByRole('button', { name: copy.decision.approveButton }).hasAttribute('disabled')).toBe(true);
    expect(screen.getByRole('button', { name: copy.decision.rejectButton }).hasAttribute('disabled')).toBe(true);
    expect(document.body.textContent).not.toMatch(/e-?mail|notified|notification sent/i);
  });

  it('rejects with the category and detailed reason composed into one recorded reason', async () => {
    const fetchMock = await openDetail({ [REJECT_URL]: () => json({ tourId: 12, status: 'Rejected' }) });

    fireEvent.click(screen.getByRole('button', { name: copy.decision.rejectButton }));
    const reasonDialog = screen.getByRole('dialog', { name: copy.rejectDialog.title });
    expect(reasonDialog.textContent).toContain(copy.decisionLive.rejectReasonHint);
    fireEvent.change(within(reasonDialog).getByLabelText(copy.rejectDialog.categoryLabel), { target: { value: 'pricing' } });
    fireEvent.change(within(reasonDialog).getByLabelText(copy.rejectDialog.reasonLabel), {
      target: { value: 'Price does not match the included services.' },
    });
    fireEvent.click(within(reasonDialog).getByRole('button', { name: copy.rejectDialog.confirmRejection }));
    fireEvent.click(
      within(screen.getByRole('dialog', { name: copy.rejectDialog.confirmTitle })).getByRole('button', {
        name: copy.rejectDialog.confirmReject,
      }),
    );

    expect(await screen.findByText(copy.decisionLive.rejectedResult)).toBeTruthy();
    const calls = postsTo(fetchMock, REJECT_URL);
    expect(calls).toHaveLength(1);
    expect(JSON.parse(calls[0][1]!.body as string)).toEqual({
      reason: 'Implausible pricing — Price does not match the included services.',
    });
  });

  it('keeps the composed reason within the 500 characters the backend accepts', async () => {
    const fetchMock = await openDetail();

    fireEvent.click(screen.getByRole('button', { name: copy.decision.rejectButton }));
    const dialog = screen.getByRole('dialog', { name: copy.rejectDialog.title });
    const reason = within(dialog).getByLabelText(copy.rejectDialog.reasonLabel);
    expect(reason.getAttribute('maxlength')).toBe('500');

    fireEvent.change(within(dialog).getByLabelText(copy.rejectDialog.categoryLabel), { target: { value: 'pricing' } });
    const limit = 500 - ('Implausible pricing'.length + 3);
    expect(reason.getAttribute('maxlength')).toBe(String(limit));

    fireEvent.change(reason, { target: { value: 'x'.repeat(limit + 1) } });
    fireEvent.click(within(dialog).getByRole('button', { name: copy.rejectDialog.confirmRejection }));

    expect(within(dialog).getByRole('alert').textContent).toBe(copy.decisionLive.reasonTooLong(limit));
    expect(screen.queryByRole('dialog', { name: copy.rejectDialog.confirmTitle })).toBeNull();
    expect(postsTo(fetchMock, REJECT_URL)).toHaveLength(0);
  });

  it('locks the controls while a decision is being saved', async () => {
    let release: (response: Response) => void = () => undefined;
    const fetchMock = await openDetail({
      [APPROVE_URL]: () => new Promise<Response>((resolve) => (release = resolve)),
    });

    checkAll();
    fireEvent.click(screen.getByRole('button', { name: copy.decision.approveButton }));
    fireEvent.click(
      within(screen.getByRole('dialog', { name: copy.approveDialog.title })).getByRole('button', { name: copy.approveDialog.confirm }),
    );

    expect(await screen.findByText(copy.decisionLive.submitting)).toBeTruthy();
    expect(screen.getByRole('button', { name: copy.decision.approveButton }).hasAttribute('disabled')).toBe(true);
    expect(screen.getByRole('button', { name: copy.decision.rejectButton }).hasAttribute('disabled')).toBe(true);
    expect(postsTo(fetchMock, APPROVE_URL)).toHaveLength(1);

    release(json({ tourId: 12, status: 'Approved' }));
    expect(await screen.findByText(copy.decisionLive.approvedResult)).toBeTruthy();
  });

  it('sends a single request even if confirm is activated twice before React re-renders', async () => {
    const fetchMock = await openDetail({ [APPROVE_URL]: () => json({ tourId: 12, status: 'Approved' }) });

    checkAll();
    fireEvent.click(screen.getByRole('button', { name: copy.decision.approveButton }));
    const confirm = within(screen.getByRole('dialog', { name: copy.approveDialog.title })).getByRole('button', {
      name: copy.approveDialog.confirm,
    });
    act(() => {
      confirm.click();
      confirm.click();
    });

    expect(await screen.findByText(copy.decisionLive.approvedResult)).toBeTruthy();
    expect(postsTo(fetchMock, APPROVE_URL)).toHaveLength(1);
  });

  it('tells the reviewer another reviewer already decided (409) and locks the panel', async () => {
    const fetchMock = await openDetail({ [APPROVE_URL]: () => json({ title: 'no longer pending', errorCode: 'operator_tour.invalid_state' }, 409) });

    checkAll();
    fireEvent.click(screen.getByRole('button', { name: copy.decision.approveButton }));
    fireEvent.click(
      within(screen.getByRole('dialog', { name: copy.approveDialog.title })).getByRole('button', { name: copy.approveDialog.confirm }),
    );

    expect((await screen.findByRole('alert')).textContent).toContain(copy.decisionLive.alreadyDecided);
    expect(navigation.replace).toHaveBeenCalledWith(expect.stringMatching(/^\/admin\/tours\/reviews\?decision=/));
    expect(screen.queryByText(copy.decisionLive.approvedResult)).toBeNull();
    expect(screen.getByRole('button', { name: copy.decision.approveButton }).hasAttribute('disabled')).toBe(true);
    expect(postsTo(fetchMock, APPROVE_URL)).toHaveLength(1);
  });

  it('reports a temporary failure (MSG127) and lets the reviewer retry successfully', async () => {
    const fetchMock = await openDetail({
      [APPROVE_URL]: [() => json({ title: 'down', errorCode: 'operator_tour.service_unavailable' }, 503), () => json({ tourId: 12 })],
    });

    const approve = async () => {
      fireEvent.click(screen.getByRole('button', { name: copy.decision.approveButton }));
      fireEvent.click(
        within(screen.getByRole('dialog', { name: copy.approveDialog.title })).getByRole('button', { name: copy.approveDialog.confirm }),
      );
    };

    checkAll();
    await approve();
    expect((await screen.findByRole('alert')).textContent).toContain(copy.decisionLive.unavailable);
    expect(screen.queryByText(copy.decisionLive.approvedResult)).toBeNull();
    await waitFor(() => expect(screen.getByRole('button', { name: copy.decision.approveButton }).hasAttribute('disabled')).toBe(false));

    await approve();
    expect(await screen.findByText(copy.decisionLive.approvedResult)).toBeTruthy();
    expect(postsTo(fetchMock, APPROVE_URL)).toHaveLength(2);
  });
});

// 2026-11-26 E2E finding (item 2.6): the queue banner said "Tour approved" for a DraftVersion
// decision, wrongly implying the live tour itself changed status rather than a draft version
// being applied to it. Fixed by giving draft-version outcomes their own banner copy.
describe('Queue banner after a decision (TM-82 §5.6)', () => {
  // The component reads the decision token from window.location.href directly (not the mocked
  // useSearchParams), so the URL bar itself must carry it, same as a real post-decision redirect.
  const withDecisionUrl = (token: string) => {
    window.history.pushState(null, '', `/admin/tours/reviews?decision=${token}`);
    navigation.params = new URLSearchParams(`decision=${token}`);
  };

  afterEach(() => {
    window.history.pushState(null, '', '/admin/tours/reviews');
  });

  it('shows draft-specific copy for a draftApproved outcome, never the first-time-submission copy', async () => {
    withDecisionUrl(rememberApprovalOutcome('draftApproved'));
    mockBackend({ 'GET /api/admin/tours/moderation-queue': () => json(moderationPage([])) });

    render(<TourReviewQueue />);

    expect(await screen.findByText(copy.decisionLive.draftApprovedResult)).toBeTruthy();
    expect(screen.queryByText(copy.decisionLive.approvedResult)).toBeNull();
  });

  it('shows draft-specific copy for a draftAlreadyDecided outcome', async () => {
    withDecisionUrl(rememberApprovalOutcome('draftAlreadyDecided'));
    mockBackend({ 'GET /api/admin/tours/moderation-queue': () => json(moderationPage([])) });

    render(<TourReviewQueue />);

    expect(await screen.findByText(copy.decisionLive.draftAlreadyDecided)).toBeTruthy();
  });

  it('still shows the first-time-submission copy for a plain approved outcome', async () => {
    withDecisionUrl(rememberApprovalOutcome('approved'));
    mockBackend({ 'GET /api/admin/tours/moderation-queue': () => json(moderationPage([])) });

    render(<TourReviewQueue />);

    expect(await screen.findByText(copy.decisionLive.approvedResult)).toBeTruthy();
  });
});
