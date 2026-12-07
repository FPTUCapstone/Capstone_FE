'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';

import { FeedbackAlert } from '@/components/ui/FeedbackAlert';
import { ROUTES } from '@/lib/routes';
import {
  ACTIVE_TRIPS_MESSAGES,
  defaultActiveTripsSearch,
  formatVietnamDateTime,
  getVietnamTodayDate,
  parseActiveTripsSearch,
  serializeActiveTripsSearch,
  validateDateRange,
  type ActiveTripsResponse,
  type ActiveTripsSearch,
} from './activeTrips';
import { ActiveTripsError, fetchActiveTrips } from './activeTripsService';

type LoadState = 'loading' | 'ready' | 'forbidden' | 'unavailable' | 'invalid' | 'invalidFilter';

export function ActiveTripsScreen() {
  const searchParams = useSearchParams();
  const queryKey = searchParams.toString();
  return <ActiveTripsContent key={queryKey} queryKey={queryKey} />;
}

function ActiveTripsContent({ queryKey }: { queryKey: string }) {
  const { push, replace } = useRouter();
  const applied = useMemo(() => parseActiveTripsSearch(new URLSearchParams(queryKey)), [queryKey]);
  const validAppliedDates = useMemo(() => validateDateRange(applied.startDateFrom, applied.startDateTo), [applied]);
  const [draft, setDraft] = useState<ActiveTripsSearch>(applied);
  const [data, setData] = useState<ActiveTripsResponse | null>(null);
  const [state, setState] = useState<LoadState>(validAppliedDates ? 'loading' : 'invalid');
  const [periodError, setPeriodError] = useState(validAppliedDates ? '' : ACTIVE_TRIPS_MESSAGES.invalidDates);
  const [retryKey, setRetryKey] = useState(0);
  const maximumStartDate = useMemo(() => getVietnamTodayDate(), []);

  useEffect(() => {
    if (!validAppliedDates) return;
    const controller = new AbortController();
    fetchActiveTrips(applied, controller.signal)
      .then((response) => {
        if (!controller.signal.aborted) { setData(response); setState('ready'); }
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted || (error instanceof DOMException && error.name === 'AbortError')) return;
        if (error instanceof ActiveTripsError && error.status === 401) {
          replace(`${ROUTES.admin.login}?returnUrl=${encodeURIComponent(ROUTES.admin.activeTrips)}`);
          return;
        }
        if (error instanceof ActiveTripsError && error.status === 400) {
          if (error.errorCode === 'ActiveTrips.InvalidDateRange') {
            setPeriodError(error.serverMessage ?? ACTIVE_TRIPS_MESSAGES.invalidDates);
            setState('invalid');
          } else {
            setState('invalidFilter');
          }
          return;
        }
        setState(error instanceof ActiveTripsError && error.status === 403 ? 'forbidden' : 'unavailable');
      });
    return () => controller.abort();
  }, [applied, retryKey, replace, validAppliedDates]);

  const navigate = (next: ActiveTripsSearch) => {
    const query = serializeActiveTripsSearch(next).toString();
    push(`${ROUTES.admin.activeTrips}${query ? `?${query}` : ''}`);
  };

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    if (!validateDateRange(draft.startDateFrom, draft.startDateTo)) {
      setPeriodError(ACTIVE_TRIPS_MESSAGES.invalidDates);
      return;
    }
    setPeriodError('');
    navigate({ ...draft, keyword: draft.keyword.trim(), destination: draft.destination.trim(), pageNumber: 1 });
  };

  const field = <K extends keyof ActiveTripsSearch>(key: K, value: ActiveTripsSearch[K]) =>
    setDraft((current) => ({ ...current, [key]: value }));

  return (
    <main className="mx-auto w-full max-w-7xl px-4 py-8 md:px-8">
      <header className="mb-6">
        <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#174B4A]">Giám sát chuyến đi</p>
        <h1 className="mt-2 text-3xl font-extrabold text-[#1C2928]">Chuyến đi đang hoạt động</h1>
        <p className="mt-2 max-w-3xl text-sm text-[#5B6E69]">Theo dõi các chuyến đi đang di chuyển, tham quan hoặc tạm gián đoạn.</p>
      </header>

      {data ? <section aria-label="Tổng quan chuyến đi" className="mb-6 grid gap-4 sm:grid-cols-3">
        <SummaryCard label="Chuyến đi đang hoạt động" value={data.summary.activeTrips} />
        <SummaryCard label="Chuyến đi có cảnh báo chưa xử lý" value={data.summary.tripsWithOpenAlerts} alert={data.summary.tripsWithOpenAlerts > 0} />
        <SummaryCard label="Du khách đang trong chuyến đi" value={data.summary.travelersOnTrip} />
      </section> : null}

      <form role="search" onSubmit={submit} className="mb-6 rounded-2xl border border-[#d7e2ef] bg-white p-4 shadow-sm">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <Field label="Từ khóa"><input aria-label="Từ khóa" value={draft.keyword} maxLength={200} onChange={(e) => field('keyword', e.target.value)} className={inputClass} placeholder="Mã chuyến đi, tên nhóm hoặc tên tour" /></Field>
          <Field label="Loại chuyến đi"><select aria-label="Loại chuyến đi" value={draft.tripType} onChange={(e) => field('tripType', e.target.value as ActiveTripsSearch['tripType'])} className={inputClass}><option value="">Tất cả</option><option value="SelfPlanned">Tự lên lịch</option><option value="Tour">Tour</option></select></Field>
          <Field label="Điểm đến"><input aria-label="Điểm đến" value={draft.destination} maxLength={300} onChange={(e) => field('destination', e.target.value)} className={inputClass} /></Field>
          <Field label="Bắt đầu từ ngày"><input aria-label="Bắt đầu từ ngày" aria-describedby={periodError ? 'period-error' : undefined} aria-invalid={Boolean(periodError)} type="date" max={maximumStartDate} value={draft.startDateFrom} onChange={(e) => field('startDateFrom', e.target.value)} className={inputClass} /></Field>
          <Field label="Bắt đầu đến ngày"><input aria-label="Bắt đầu đến ngày" aria-describedby={periodError ? 'period-error' : undefined} aria-invalid={Boolean(periodError)} type="date" max={maximumStartDate} value={draft.startDateTo} onChange={(e) => field('startDateTo', e.target.value)} className={inputClass} /></Field>
          <Field label="Tình trạng cảnh báo"><select aria-label="Tình trạng cảnh báo" value={draft.alertState} onChange={(e) => field('alertState', e.target.value as ActiveTripsSearch['alertState'])} className={inputClass}><option value="">Tất cả</option><option value="WithOpenAlerts">Có cảnh báo chưa xử lý</option><option value="WithoutOpenAlerts">Không có cảnh báo chưa xử lý</option></select></Field>
        </div>
        {periodError ? <p id="period-error" role="alert" className="mt-3 text-sm font-semibold text-[#8c1030]">{periodError}</p> : null}
        <div className="mt-4 flex flex-wrap gap-3">
          <button type="submit" className="rounded-xl bg-[#174B4A] px-5 py-2.5 text-sm font-bold text-white hover:bg-[#103B39]">Áp dụng bộ lọc</button>
          <button type="button" onClick={() => { const next = defaultActiveTripsSearch(); setDraft(next); setPeriodError(''); navigate(next); }} className="rounded-xl border border-[#9fb3c8] px-5 py-2.5 text-sm font-bold text-[#243b53] hover:bg-[#edf2f7]">Xóa bộ lọc</button>
        </div>
      </form>

      {state === 'loading' ? <div role="status" className="rounded-2xl border border-[#d7e2ef] bg-white p-8 text-center text-[#5B6E69]">Đang tải chuyến đi…</div> : null}
      {state === 'forbidden' ? <FeedbackAlert tone="error" title="Không có quyền truy cập">{ACTIVE_TRIPS_MESSAGES.forbidden}</FeedbackAlert> : null}
      {state === 'invalidFilter' ? <FeedbackAlert tone="error" title="Bộ lọc không hợp lệ">{ACTIVE_TRIPS_MESSAGES.invalidFilter}</FeedbackAlert> : null}
      {state === 'unavailable' ? <FeedbackAlert tone="error" title="Không tải được chuyến đi"><p>{ACTIVE_TRIPS_MESSAGES.unavailable}</p><button type="button" onClick={() => { setState('loading'); setData(null); setRetryKey((value) => value + 1); }} className="mt-2 rounded-lg border border-current px-3 py-1 font-bold">Thử lại</button></FeedbackAlert> : null}
      {state === 'ready' && data?.items.length === 0 ? <FeedbackAlert title="Không có chuyến đi đang hoạt động">{ACTIVE_TRIPS_MESSAGES.empty}</FeedbackAlert> : null}
      {state === 'ready' && data && data.items.length > 0 ? <>
        <div className="max-w-full overflow-x-auto rounded-2xl border border-[#d7e2ef] bg-white shadow-sm" tabIndex={0} aria-label="Bảng chuyến đi, cuộn ngang trên màn hình nhỏ">
          <table className="min-w-[1200px] w-full border-collapse text-left text-sm">
            <thead className="bg-[#103B39] text-xs uppercase tracking-wide text-white"><tr>{['Mã chuyến đi','Loại chuyến đi','Trạng thái','Nhóm hoặc du khách','Điểm đến','Ngày bắt đầu','Ngày hiện tại','Thành viên','Cảnh báo chưa xử lý','Thao tác'].map((heading) => <th key={heading} className="px-4 py-3" scope="col">{heading}</th>)}</tr></thead>
            <tbody>{data.items.map((trip) => <tr key={trip.tripId} className="border-t border-[#e6edf5]">
              <td className="px-4 py-3 font-mono font-bold text-[#1C2928]"><Link href={ROUTES.admin.activeTripDetails(trip.tripId)} className="underline decoration-[#9fb3c8] underline-offset-2 hover:text-[#174B4A] hover:decoration-[#174B4A]">{trip.tripCode}</Link></td>
              <td className="px-4 py-3"><Badge>{trip.tripType === 'SelfPlanned' ? 'Tự lên lịch' : 'Tour'}</Badge></td>
              <td className="px-4 py-3"><div className="flex flex-wrap gap-1.5"><Badge alert={trip.currentState === 'Interrupted'}>{{ Navigating: 'Đang di chuyển', Exploring: 'Đang tham quan', Interrupted: 'Tạm gián đoạn' }[trip.currentState]}</Badge>{trip.refundReviewRequired ? <Badge alert>{ACTIVE_TRIPS_MESSAGES.refundReviewRequired}</Badge> : null}</div></td>
              <td className="px-4 py-3 font-medium">{trip.groupOrTraveler}</td><td className="px-4 py-3">{trip.destination ?? 'Chưa có thông tin'}</td>
              <td className="px-4 py-3 whitespace-nowrap">{formatVietnamDateTime(trip.startedAtUtc)}</td><td className="px-4 py-3">{trip.currentDay ?? 'Chưa có thông tin'}</td>
              <td className="px-4 py-3">{trip.members}</td><td className={`px-4 py-3 font-bold ${trip.openAlerts ? 'text-[#b42318]' : 'text-[#5B6E69]'}`}>{trip.openAlerts}</td>
              <td className="px-4 py-3"><Link href={ROUTES.admin.activeTripDetails(trip.tripId)} aria-label={`Xem chi tiết chuyến đi ${trip.tripCode}`} className="inline-flex whitespace-nowrap rounded-lg border border-[#174B4A] px-3 py-2 font-bold text-[#174B4A] hover:bg-[#e6f7f0] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#174B4A]">Xem chi tiết</Link></td>
            </tr>)}</tbody>
          </table>
        </div>
        <div className="mt-4 flex flex-col gap-3 text-sm text-[#5B6E69] sm:flex-row sm:items-center sm:justify-between">
          <p>{data.totalCount} chuyến đi · Trang {data.pageNumber}/{Math.max(data.totalPages, 1)}</p>
          <div className="flex gap-2"><PageButton disabled={data.pageNumber <= 1} onClick={() => navigate({ ...applied, pageNumber: data.pageNumber - 1 })}>Trang trước</PageButton><PageButton disabled={data.pageNumber >= data.totalPages} onClick={() => navigate({ ...applied, pageNumber: data.pageNumber + 1 })}>Trang sau</PageButton></div>
        </div>
      </> : null}
    </main>
  );
}

const inputClass = 'mt-1 w-full rounded-xl border border-[#bcccdc] bg-white px-3 py-2.5 text-sm text-[#103B39] outline-none focus:border-[#174B4A] focus:ring-2 focus:ring-[#71f8e4]/40';
function Field({ label, children }: { label: string; children: React.ReactNode }) { return <label className="text-xs font-bold uppercase tracking-wide text-[#334e68]">{label}{children}</label>; }
function SummaryCard({ label, value, alert = false }: { label: string; value: number; alert?: boolean }) { return <div className={`rounded-2xl border bg-white p-5 shadow-sm ${alert ? 'border-[#f3a79d]' : 'border-[#d7e2ef]'}`}><p className="text-xs font-bold uppercase tracking-wide text-[#5B6E69]">{label}</p><p className={`mt-2 text-3xl font-extrabold ${alert ? 'text-[#b42318]' : 'text-[#1C2928]'}`}>{value}</p></div>; }
function Badge({ children, alert = false }: { children: React.ReactNode; alert?: boolean }) { return <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-bold ${alert ? 'bg-[#fdecef] text-[#8c1030]' : 'bg-[#e6f7f0] text-[#085b3e]'}`}>{children}</span>; }
function PageButton({ children, ...props }: React.ButtonHTMLAttributes<HTMLButtonElement>) { return <button type="button" {...props} className="rounded-lg border border-[#9fb3c8] px-4 py-2 font-bold text-[#243b53] disabled:cursor-not-allowed disabled:opacity-40">{children}</button>; }
