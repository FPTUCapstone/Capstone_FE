'use client';

import { useEffect, useState } from 'react';

import { PageHeader } from '@/components/layout/PageHeader';
import { FeedbackAlert } from '@/components/ui/FeedbackAlert';
import { useWebSession } from '@/features/auth/session/useWebSession';
import { ROUTES } from '@/lib/routes';
import { formatRunDate, formatVnd, PAYOUT_KIND_LABELS, PAYOUT_STATUS_LABELS, type PayoutSettlementStatus, type PayoutSettlementsResponse } from './payoutSettlements';
import { fetchOperatorPayoutSettlementHistory, OperatorPayoutSettlementsError } from './payoutSettlementsService';

type LoadState = 'loading' | 'ready' | 'forbidden' | 'unavailable';
const PAGE_SIZE = 20;

/**
 * PD-13 (Payout Settlement History, Table 4.2 row 91): a Tour Operator's own settlements,
 * read-only, per booking. Rendered inside `PartnerRouteGuard` (route="dashboard", same check the
 * bank-account page at `/partner/payouts` already uses), so only an Approved Tour Operator ever
 * reaches this component. No filters — the SRS's one-line description does not ask for any (spec
 * Open question 6, undecided; add them later if confirmed, reusing Screen 1's filter bar).
 */
export function PayoutSettlementHistoryScreen() {
  const { context } = useWebSession();
  const [data, setData] = useState<PayoutSettlementsResponse | null>(null);
  const [state, setState] = useState<LoadState>('loading');
  const [pageNumber, setPageNumber] = useState(1);
  const [reloadToken, setReloadToken] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    fetchOperatorPayoutSettlementHistory(pageNumber, PAGE_SIZE, controller.signal)
      .then((response) => {
        if (!controller.signal.aborted) {
          setData(response);
          setState('ready');
        }
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted || (error instanceof DOMException && error.name === 'AbortError')) return;
        setState(error instanceof OperatorPayoutSettlementsError && error.status === 403 ? 'forbidden' : 'unavailable');
      });
    return () => controller.abort();
  }, [pageNumber, reloadToken]);

  // Defence-in-depth (plan Task 7): the backend already scopes this query to the signed-in
  // operator; never trust a row whose operator id differs from the session's own.
  const ownItems = data?.items.filter((item) => item.tourOperatorUserId === context?.userId) ?? [];
  const totalPages = data ? Math.max(1, Math.ceil(data.totalCount / data.pageSize)) : 1;

  return (
    <section className="w-full text-[#1C2928]">
      <PageHeader
        className="mb-6"
        backLink={{ href: ROUTES.partner.payouts, label: 'Tài khoản ngân hàng nhận tiền' }}
        eyebrow="Đối soát thanh toán"
        title="Lịch sử đối soát thanh toán"
        description="Các khoản chi trả đã lên lịch và đã thực hiện, theo từng đơn đặt tour."
      />

      {state === 'loading' ? (
        <div role="status" className={panel}>
          Đang tải lịch sử đối soát…
        </div>
      ) : null}
      {state === 'forbidden' ? (
        <FeedbackAlert tone="error" title="Không có quyền truy cập">
          Bạn không có quyền sử dụng chức năng này.
        </FeedbackAlert>
      ) : null}
      {state === 'unavailable' ? (
        <FeedbackAlert tone="error" title="Không tải được lịch sử đối soát">
          <p>Vui lòng kiểm tra kết nối rồi thử lại.</p>
          <button
            type="button"
            onClick={() => {
              setState('loading');
              setReloadToken((value) => value + 1);
            }}
            className="mt-2 rounded-lg border border-current px-3 py-1 font-bold"
          >
            Thử lại
          </button>
        </FeedbackAlert>
      ) : null}
      {state === 'ready' && ownItems.length === 0 ? <FeedbackAlert>Chưa có khoản đối soát nào.</FeedbackAlert> : null}
      {state === 'ready' && ownItems.length > 0 ? (
        <>
          <div className="max-w-full overflow-x-auto rounded-2xl border border-[#DCE2DD] bg-white shadow-xs" tabIndex={0}>
            <table className="min-w-[800px] w-full text-left text-sm">
              <caption className="sr-only">Lịch sử đối soát thanh toán</caption>
              <thead className="border-b border-[#DCE2DD] bg-[#F7F5EF] text-xs font-bold uppercase tracking-wider text-[#5B6E69]">
                <tr>
                  {['Đơn đặt tour', 'Ngày chi trả', 'Loại', 'Số tiền chi trả', 'Trạng thái', 'Mã giao dịch'].map((heading) => (
                    <th key={heading} scope="col" className={`px-4 py-3${heading === 'Số tiền chi trả' ? ' text-right' : ''}`}>
                      {heading}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {ownItems.map((item) => (
                  <tr key={item.settlementId ?? `awaiting-${item.bookingId}-${item.kind}`} className="border-t border-[#ECEEEB] transition hover:bg-[#F7F5EF]/50">
                    <td className="px-4 py-3 font-mono font-bold text-[#1C2928]">{item.bookingCode ?? item.bookingId}</td>
                    <td className="px-4 py-3 whitespace-nowrap">{item.runDate ? formatRunDate(item.runDate) : 'Chưa lên lịch'}</td>
                    <td className="px-4 py-3">{PAYOUT_KIND_LABELS[item.kind]}</td>
                    <td className="px-4 py-3 text-right whitespace-nowrap font-bold">{formatVnd(item.payoutAmount)}</td>
                    <td className="px-4 py-3">
                      <Badge status={item.status}>{PAYOUT_STATUS_LABELS[item.status]}</Badge>
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">{item.transferReference ?? 'Chưa có'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <footer className="mt-4 flex flex-col gap-3 text-sm text-[#5B6E69] sm:flex-row sm:items-center sm:justify-between">
            <p>
              {data!.totalCount} khoản đối soát · Trang {data!.pageNumber} / {totalPages}
            </p>
            <div className="flex gap-2">
              <PageButton disabled={pageNumber <= 1} onClick={() => setPageNumber((value) => value - 1)}>
                Trang trước
              </PageButton>
              <PageButton disabled={pageNumber >= totalPages} onClick={() => setPageNumber((value) => value + 1)}>
                Trang sau
              </PageButton>
            </div>
          </footer>
        </>
      ) : null}
    </section>
  );
}

const panel = 'rounded-2xl border border-[#DCE2DD] bg-white p-8 text-center text-[#5B6E69]';

const STATUS_BADGE_CLASSES: Readonly<Record<PayoutSettlementStatus, string>> = {
  'Awaiting Window': 'border-slate-200 bg-slate-100 text-slate-700',
  Scheduled: 'border-amber-200 bg-amber-50 text-amber-800',
  Processing: 'border-sky-200 bg-sky-50 text-sky-800',
  Settled: 'border-[#CBE0D4] bg-[#E8F0EA] text-[#103B39]',
  SettlementFailed: 'border-rose-200 bg-rose-50 text-rose-800',
  Resolved: 'border-[#CBE0D4] bg-[#E8F0EA] text-[#103B39]',
};

function Badge({ status, children }: { status: PayoutSettlementStatus; children: React.ReactNode }) {
  return <span className={`inline-flex whitespace-nowrap rounded-full border px-2.5 py-0.5 text-xs font-bold ${STATUS_BADGE_CLASSES[status]}`}>{children}</span>;
}

function PageButton({ children, ...props }: React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type="button"
      {...props}
      className="rounded-xl border border-[#DCE2DD] bg-white px-4 py-2 text-xs font-bold text-[#1C2928] transition hover:bg-[#F7F5EF] disabled:cursor-not-allowed disabled:opacity-40"
    >
      {children}
    </button>
  );
}
