'use client';
import { ServiceOps } from '@/features/commercial-services/ServiceOps';

import { useEffect, useState } from 'react';
import { ActionButton } from '@/components/ui/ActionButton';
import { StaffRefundService, type PendingServiceRefund } from '@/features/hotel-service-provider/services/staffRefundService';
import { formatDateTime, formatVnd } from '@/features/hotel-service-provider/utils/formatters';
import { errorText } from '@/lib/vietnameseText';

const PAGE_SIZE = 20;
const STATUS_LABELS: Record<string, string> = {
  Cancelled: 'Đã hủy', Confirmed: 'Đã xác nhận', AwaitingPayment: 'Chờ thanh toán', PaymentExpired: 'Hết hạn thanh toán',
  Completed: 'Đã hoàn thành', NoShow: 'Vắng mặt', Rejected: 'Đã từ chối', Expired: 'Hết hạn', PendingConfirmation: 'Chờ xác nhận',
};
const WHO: Record<string, string> = { Traveler: 'Du khách', Provider: 'Đối tác', System: 'Hệ thống' };

/** Staff review disputed transfers. Providers perform bank transfers. */
export function ServiceRefundsScreen() {
  const [olderThanDays, setOlderThanDays] = useState<number | undefined>(undefined);
  const [page, setPage] = useState(1);
  const [data, setData] = useState<{ items: PendingServiceRefund[]; totalCount: number } | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    let cancelled = false;
    StaffRefundService.list({ olderThanDays, page, pageSize: PAGE_SIZE })
      .then((result) => { if (!cancelled) { setData({ items: result.items, totalCount: result.totalCount }); setError(''); } })
      .catch((reason: unknown) => { if (!cancelled) { setData(null); setError(errorText(reason, 'Chưa thể tải danh sách hoàn tiền.')); } })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [olderThanDays, page, revision]);

  const pages = data ? Math.max(1, Math.ceil(data.totalCount / PAGE_SIZE)) : 1;
  const resolve = async (item: PendingServiceRefund, decision: 'verified' | 'retry') => {
    const action = decision === 'verified' ? 'Đã xác minh khách nhận đủ khoản chuyển' : 'Đã xác minh chuyển thất bại, yêu cầu chuyển lại';
    const evidence = window.prompt(action + ' ' + formatVnd(item.refundReported ?? 0) + ' · ' + item.requestCode + '. Nhập căn cứ đối soát (5–300 ký tự, không ghi thông tin tài khoản).')?.trim();
    if (!evidence) return;
    if (evidence.length < 5 || evidence.length > 300) { setError('Căn cứ cần từ 5 đến 300 ký tự.'); return; }
    setLoading(true);
    try { await StaffRefundService.resolve(item, decision, evidence); reload(); }
    catch { setError('Chưa thể đối soát. Hãy tải lại đơn trước khi thử lại.'); setLoading(false); }
  };
  const reload = () => { setLoading(true); setError(''); setRevision((value) => value + 1); };

  return <div className="mx-auto max-w-7xl space-y-5 p-4 sm:p-8" lang="vi">
    <header>
      <h1 className="text-2xl font-bold">Hoàn tiền dịch vụ chờ xử lý</h1>
      <p className="mt-2 text-sm text-brand-textSecondary">Các khoản đối tác dịch vụ còn phải hoàn cho du khách. Đối tác chuyển khoản. Nhân viên kiểm tra chứng từ khi có tranh chấp.</p>
    </header>
    <ServiceOps role="admin"/>
    <div className="flex flex-wrap items-end gap-3">
      <label className="text-sm font-semibold">Chờ từ
        <select value={olderThanDays === undefined ? '' : String(olderThanDays)} onChange={(event) => { setLoading(true); setPage(1); setOlderThanDays(event.target.value === '' ? undefined : Number(event.target.value)); }} className="ml-2 min-h-11 rounded-xl border border-brand-border bg-white px-3 text-sm font-normal">
          <option value="">Tất cả</option>
          <option value="3">3 ngày trở lên</option>
          <option value="7">7 ngày trở lên</option>
        </select>
      </label>
    </div>
    {error && <div role="alert" className="flex flex-wrap items-center gap-3 rounded-xl bg-red-50 p-4 text-sm text-red-800"><span>{error}</span><ActionButton onClick={reload}>Thử lại</ActionButton></div>}
    {loading ? <p role="status">Đang tải danh sách hoàn tiền…</p> : data && (data.items.length === 0
      ? <div className="rounded-2xl border border-brand-border bg-white p-8 text-center text-sm text-brand-textSecondary">Không có khoản hoàn tiền dịch vụ nào đang chờ xử lý.</div>
      : <>
        <div className="overflow-x-auto rounded-2xl border border-brand-border bg-white">
          <table role="table" className="block w-full text-left text-sm md:table">
            <caption className="sr-only">Hoàn tiền dịch vụ chờ xử lý</caption>
            <thead role="rowgroup" className="sr-only bg-brand-surface md:not-sr-only md:table-header-group"><tr role="row" className="md:table-row">
              {['Mã yêu cầu', 'Dịch vụ', 'Nhà cung cấp', 'Trạng thái', 'Hủy bởi', 'Đã thanh toán', 'Cần hoàn', 'Chờ từ'].map((head) => <th key={head} role="columnheader" scope="col" className="px-4 py-3 font-semibold">{head}</th>)}
            </tr></thead>
            <tbody role="rowgroup" className="block md:table-row-group">{data.items.map((item) => <tr key={item.bookingId} role="row" className="block border-t border-brand-border align-top md:table-row">
              <td role="cell" data-label="Mã yêu cầu" className="flex items-start justify-between gap-4 px-4 py-2 before:shrink-0 before:text-xs before:font-semibold before:text-brand-textSecondary before:content-[attr(data-label)] md:table-cell md:py-4 md:before:content-none font-mono font-semibold">{item.requestCode}</td>
              <td role="cell" data-label="Dịch vụ" className="flex items-start justify-between gap-4 px-4 py-2 before:shrink-0 before:text-xs before:font-semibold before:text-brand-textSecondary before:content-[attr(data-label)] md:table-cell md:py-4 md:before:content-none">{item.serviceName}</td>
              <td role="cell" data-label="Nhà cung cấp" className="flex items-start justify-between gap-4 px-4 py-2 before:shrink-0 before:text-xs before:font-semibold before:text-brand-textSecondary before:content-[attr(data-label)] md:table-cell md:py-4 md:before:content-none">{item.providerName}</td>
              <td role="cell" data-label="Trạng thái" className="flex items-start justify-between gap-4 px-4 py-2 before:shrink-0 before:text-xs before:font-semibold before:text-brand-textSecondary before:content-[attr(data-label)] md:table-cell md:py-4 md:before:content-none">{STATUS_LABELS[item.status] ?? item.status}</td>
              <td role="cell" data-label="Hủy bởi" className="flex items-start justify-between gap-4 px-4 py-2 before:shrink-0 before:text-xs before:font-semibold before:text-brand-textSecondary before:content-[attr(data-label)] md:table-cell md:py-4 md:before:content-none">{item.cancelledBy ? WHO[item.cancelledBy] : '—'}</td>
              <td role="cell" data-label="Đã thanh toán" className="flex items-start justify-between gap-4 px-4 py-2 before:shrink-0 before:text-xs before:font-semibold before:text-brand-textSecondary before:content-[attr(data-label)] md:table-cell md:py-4 md:before:content-none font-mono">{formatVnd(item.amountPaid)}</td>
              <td role="cell" data-label="Cần hoàn" className="flex items-start justify-between gap-4 px-4 py-2 before:shrink-0 before:text-xs before:font-semibold before:text-brand-textSecondary before:content-[attr(data-label)] md:table-cell md:py-4 md:before:content-none font-mono font-semibold"><div>{formatVnd(item.refundAmount)}
                {item.refundDisputedAt && <p className="text-red-800">Khách báo chưa nhận đủ</p>}
                {item.refundReference && <p className="break-all">{item.refundReference} · {formatVnd(item.refundReported ?? 0)}</p>}
                {item.refundVersion && item.refundDisputedAt && !!item.refundReported && <div className="flex flex-wrap gap-2">
                  <ActionButton onClick={() => void resolve(item, 'verified')}>Đã xác minh tiền đến</ActionButton>
                  <ActionButton onClick={() => void resolve(item, 'retry')}>Chuyển thất bại</ActionButton>
                </div>}
              </div></td>
              <td role="cell" data-label="Chờ từ" className="flex items-start justify-between gap-4 px-4 py-2 before:shrink-0 before:text-xs before:font-semibold before:text-brand-textSecondary before:content-[attr(data-label)] md:table-cell md:py-4 md:before:content-none"><p>{formatDateTime(item.pendingSinceUtc)}</p><p className="mt-1 text-xs text-brand-textSecondary">{item.daysPending} ngày</p></td>
            </tr>)}</tbody>
          </table>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3 text-sm">
          <span>Trang {page} / {pages} · {data.totalCount} khoản</span>
          <div className="flex gap-2">
            <ActionButton variant="outline" disabled={page <= 1} onClick={() => { setLoading(true); setPage((value) => value - 1); }}>Trang trước</ActionButton>
            <ActionButton variant="outline" disabled={page >= pages} onClick={() => { setLoading(true); setPage((value) => value + 1); }}>Trang sau</ActionButton>
          </div>
        </div>
      </>)}
  </div>;
}
