'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { PageHeader } from '@/components/layout/PageHeader';
import { FeedbackAlert } from '@/components/ui/FeedbackAlert';
import { ROUTES } from '@/lib/routes';
import { postTripComplaintVi } from '@/features/complaints/submit/resources/vi';
import { complaintStatusClass, complaintStatusLabel, formatDateTime, formatVnd, type OperatorComplaintPage } from './operatorPostTripComplaints';
import { fetchOperatorComplaints, OperatorComplaintError } from './operatorPostTripComplaintsService';

export function OperatorComplaintListScreen() {
  const [data, setData] = useState<OperatorComplaintPage | null>(null);
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [reload, setReload] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    fetchOperatorComplaints(page, status || undefined, controller.signal).then(setData).catch((reason: unknown) => {
      if (!controller.signal.aborted) setError(reason instanceof OperatorComplaintError ? reason.message : 'Không tải được danh sách khiếu nại.');
    }).finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [page, status, reload]);
  const refresh = () => {
    setLoading(true);
    setError(null);
    setReload((value) => value + 1);
  };
  const changeStatus = (value: string) => {
    setLoading(true);
    setError(null);
    setStatus(value);
    setPage(1);
  };
  const changePage = (nextPage: number) => {
    setLoading(true);
    setError(null);
    setPage(nextPage);
  };
  const totalPages = data ? Math.max(1, Math.ceil(data.totalCount / data.pageSize)) : 1;
  return (
    <main className="mx-auto w-full max-w-6xl px-4 py-5 text-[#1C2928] md:px-8">
      <PageHeader
        className="mb-6"
        eyebrow="Khiếu nại sau chuyến đi"
        title="Khiếu nại của khách hàng"
        description="Xem khiếu nại về tour của bạn và phản hồi trước hạn."
      />
      <div className="mb-5 flex flex-wrap items-center gap-3 rounded-2xl border border-[#DCE2DD] bg-white p-4 shadow-xs">
        <label className="text-xs font-bold uppercase tracking-wider text-[#5B6E69]" htmlFor="complaint-status">Trạng thái</label>
        <select
          id="complaint-status"
          value={status}
          onChange={(event) => changeStatus(event.target.value)}
          className="rounded-xl border border-[#DCE2DD] bg-[#F7F5EF]/60 px-3 py-2 text-sm font-semibold text-[#1C2928] outline-none focus:border-[#174B4A] focus:bg-white"
        >
          <option value="">Tất cả trạng thái</option>
          <option value="AwaitingOperatorResponse">Chờ bạn phản hồi</option>
          <option value="AwaitingTravelerResponse">Chờ du khách phản hồi</option>
          <option value="AwaitingStaffReview">Chờ nhân viên xem xét</option>
          <option value="AwaitingStaffEvidence">Chờ bổ sung bằng chứng</option>
          <option value="Resolved">Đã giải quyết</option>
          <option value="Rejected">Bị từ chối</option>
          <option value="Expired">Đã hết hạn</option>
        </select>
      </div>
      {loading ? <div role="status" className="rounded-2xl border border-[#DCE2DD] bg-white p-6 text-sm text-[#5B6E69]">Đang tải danh sách khiếu nại…</div> : null}
      {error ? <FeedbackAlert tone="error" title="Không tải được danh sách khiếu nại"><p>{error}</p><button type="button" onClick={refresh} className="mt-3 rounded-lg border border-current px-3 py-1 font-bold">Thử lại</button></FeedbackAlert> : null}
      {!loading && !error ? (
        <>
          <div className="overflow-x-auto rounded-2xl border border-[#DCE2DD] bg-white shadow-xs">
            <table className="min-w-full text-left text-sm">
              <thead className="border-b border-[#DCE2DD] bg-[#F7F5EF] text-xs font-bold uppercase tracking-wider text-[#5B6E69]">
                <tr>
                  <th className="px-4 py-3">Đơn đặt tour</th>
                  <th className="px-4 py-3">Lý do</th>
                  <th className="px-4 py-3">Hạn phản hồi</th>
                  <th className="px-4 py-3 text-right">Có thể hoàn</th>
                  <th className="px-4 py-3">Trạng thái</th>
                  <th className="px-4 py-3" />
                </tr>
              </thead>
              <tbody>
                {data?.items.map((item) => (
                  <tr key={item.complaintId} className="border-t border-[#ECEEEB] transition hover:bg-[#F7F5EF]/50">
                    <td className="px-4 py-3">
                      <p className="font-mono font-bold text-[#1C2928]">{item.bookingCode}</p>
                      <p className="max-w-48 truncate text-xs text-[#5B6E69]">{item.tourTitle}</p>
                    </td>
                    <td className="px-4 py-3">
                      {(postTripComplaintVi.categories as Readonly<Record<string, string>>)[item.reasonCategory] ?? item.reasonCategory}
                      <p className="text-xs text-[#5B6E69]">{item.evidenceCount} tệp bằng chứng</p>
                    </td>
                    <td className="px-4 py-3 text-xs text-[#5B6E69]">{formatDateTime(item.responseDeadlineUtc)}</td>
                    <td className="px-4 py-3 text-right tabular-nums font-bold text-[#1C2928]">{formatVnd(item.refundableAmount)}</td>
                    <td className="px-4 py-3">
                      <span className={`inline-flex whitespace-nowrap rounded-full border px-2.5 py-0.5 text-xs font-bold ${complaintStatusClass(item.status)}`}>{complaintStatusLabel(item.status)}</span>
                    </td>
                    <td className="px-4 py-3">
                      <Link className="font-bold text-[#174B4A] hover:text-[#103B39] hover:underline" href={ROUTES.partner.postTripComplaint(item.complaintId)}>Xem</Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {data?.items.length === 0 ? <p className="p-8 text-center text-sm text-[#5B6E69]">Không có khiếu nại nào.</p> : null}
          </div>
          <div className="mt-4 flex items-center justify-end gap-3 text-sm text-[#5B6E69]">
            <button type="button" disabled={page <= 1} onClick={() => changePage(page - 1)} className="rounded-xl border border-[#DCE2DD] bg-white px-3.5 py-2 text-xs font-bold text-[#1C2928] transition hover:bg-[#F7F5EF] disabled:opacity-40">Trang trước</button>
            <span>Trang {page} / {totalPages}</span>
            <button type="button" disabled={page >= totalPages} onClick={() => changePage(page + 1)} className="rounded-xl border border-[#DCE2DD] bg-white px-3.5 py-2 text-xs font-bold text-[#1C2928] transition hover:bg-[#F7F5EF] disabled:opacity-40">Trang sau</button>
          </div>
        </>
      ) : null}
    </main>
  );
}
