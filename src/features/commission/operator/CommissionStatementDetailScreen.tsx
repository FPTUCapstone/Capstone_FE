'use client';

import Link from 'next/link';
import { errorText } from '@/lib/vietnameseText';
import { CommissionCalculationBreakdown } from './CommissionCalculationBreakdown';
import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { ActionButton } from '@/components/ui/ActionButton';
import { FeedbackAlert } from '@/components/ui/FeedbackAlert';
import { LegalModal } from '@/components/ui/LegalModal';
import { PartnerWorkspaceLayout } from '@/features/operator/common/components/PartnerWorkspaceLayout';
import { commissionDateTime, commissionDate, commissionMoney, commissionPeriod, commissionStatus, commissionStatusClass, readCommissionResponse, readStatement, safePayOsCheckout, type CommissionStatement } from './commission';

export function CommissionStatementDetailScreen({ statementId }: { statementId: string }) {
  const [statement, setStatement] = useState<CommissionStatement | null>(null);
  const [loading, setLoading] = useState(true); const [busy, setBusy] = useState(false);
  const [error, setError] = useState(''); const [confirmMock, setConfirmMock] = useState(false);
  const searchParams = useSearchParams();
  const payosCancelled = searchParams.get('status') === 'CANCELLED' || searchParams.get('cancel') === 'true';
  const load = useCallback(async (signal?: AbortSignal) => {
    setLoading(true);
    try {
      const response = await fetch(`/api/v1/operator/commission-statements/${encodeURIComponent(statementId)}`, { cache: 'no-store', signal });
      const value = readStatement(await readCommissionResponse(response));
      if (!signal?.aborted) { setStatement(value); setError(''); }
    } catch (e) { if (!signal?.aborted) setError(errorText(e, 'Chưa tải được đối soát.')); }
    finally { if (!signal?.aborted) setLoading(false); }
  }, [statementId]);
  useEffect(() => {
    const abort = new AbortController(); const timer = window.setTimeout(() => void load(abort.signal), 0);
    const refresh = () => { void load(abort.signal); };
    window.addEventListener('focus', refresh);
    return () => { abort.abort(); window.clearTimeout(timer); window.removeEventListener('focus', refresh); };
  }, [load]);

  async function pay(mock = false) {
    if (!statement || busy) return;
    if (mock && (!statement.payment?.canCompleteMock || statement.payment.provider !== 'Mock' || !statement.allowedActions.includes('CompleteMock'))) return;
    setBusy(true); setError('');
    try {
      const response = await fetch(`/api/v1/operator/commission-statements/${encodeURIComponent(statementId)}/${mock ? 'mock-complete' : 'payment-link'}`, {
        method: 'POST', ...(mock ? { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ paymentId: statement.payment!.paymentId }) } : {}),
      });
      const data = await readCommissionResponse(response);
      if (!mock) {
        const rec = data && typeof data === 'object' && !Array.isArray(data) ? data as Record<string, unknown> : null;
        const url = rec?.checkoutUrl;
        if (safePayOsCheckout(url)) { window.location.href = url; return; }
      }
      setConfirmMock(false); await load();
    } catch (e) { setError(errorText(e, 'Chưa thể tạo thanh toán.')); }
    finally { setBusy(false); }
  }

  async function payForce() {
    if (!statement || busy) return;
    setBusy(true); setError('');
    try {
      const response = await fetch(
        `/api/v1/operator/commission-statements/${encodeURIComponent(statementId)}/payment-link?force=true`,
        { method: 'POST' },
      );
      const data = await readCommissionResponse(response);
      const rec = data && typeof data === 'object' && !Array.isArray(data) ? data as Record<string, unknown> : null;
      const url = rec?.checkoutUrl;
      if (safePayOsCheckout(url)) { window.location.href = url; return; }
      await load();
    } catch (e) { setError(e instanceof Error ? e.message : 'Chưa thể tạo thanh toán.'); }
    finally { setBusy(false); }
  }

  const s = statement;
  const noPaymentRequired = s?.commissionAmountVnd === 0;
  const isCancelled = s?.status === 'Cancelled';
  const statusSubtitle = noPaymentRequired
    ? 'Khoản điều chỉnh đã được ghi nhận trong bảng đối soát.'
    : isCancelled
      ? 'Bảng đối soát đã bị hủy, không cần thanh toán.'
      : s?.status === 'Paid'
        ? `Đã ghi nhận ngày ${commissionDate(s.paidAtUtc)}.`
        : `Thanh toán cho TripMate trước ${commissionDate(s?.dueAtUtc)}.`;
  const amountLabel = isCancelled
    ? 'Hoa hồng đã hủy'
    : s?.status === 'Paid'
      ? 'Hoa hồng đã thanh toán'
      : 'Hoa hồng phải trả';
  const mockReady = !isCancelled && !!s?.allowedActions.includes('CompleteMock') && s.payment?.provider === 'Mock' && s.payment.canCompleteMock;
  const checkout = s?.payment?.provider === 'PayOS' && s.payment.status === 'Pending' && safePayOsCheckout(s.payment.checkoutUrl) ? s.payment.checkoutUrl : null;
  return <PartnerWorkspaceLayout activeTab="commissions"><div className="mx-auto max-w-4xl space-y-5 p-4 sm:p-6">
    <Link href="/partner/commission-statements" className="inline-flex min-h-11 items-center font-semibold text-brand-teal">← Danh sách đối soát</Link>
    <div className="flex flex-wrap items-start justify-between gap-3"><h1 className="text-2xl font-bold">{s ? `Hoa hồng tháng ${commissionPeriod(s.period)}` : 'Chi tiết đối soát'}</h1><ActionButton variant="outline" disabled={busy || loading} onClick={() => void load()}>Cập nhật trạng thái</ActionButton></div>
    {loading ? <p role="status">Đang tải đối soát…</p> : null}
    {error ? <FeedbackAlert tone="error">{error}</FeedbackAlert> : null}
    {s ? <>
      <section className={`flex flex-wrap items-start justify-between gap-4 rounded-2xl border p-5 ${isCancelled ? 'border-slate-200 bg-slate-50' : 'border-brand-border bg-brand-lightTeal'}`}><div><p className="text-sm text-brand-textSecondary">{s.statementCode ?? `Đối soát #${s.id}`}</p><span className={`mt-3 inline-block rounded-lg px-3 py-1 text-sm font-semibold ${commissionStatusClass(s.status)}`}>{noPaymentRequired ? 'Không cần thanh toán kỳ này' : commissionStatus(s.status)}</span><p className="mt-3 text-sm text-brand-textSecondary">{statusSubtitle}</p></div><div className="ml-auto text-right"><p className="text-sm text-brand-textSecondary">{amountLabel}</p><p className={`mt-2 text-3xl font-extrabold tabular-nums ${isCancelled ? 'text-slate-400 line-through' : 'text-brand-teal'}`}>{commissionMoney(s.commissionAmountVnd)}</p></div></section>
      <section className="rounded-2xl border border-brand-border bg-white p-5"><h2 className="font-bold">Cách tính hoa hồng</h2><dl className="mt-3 divide-y divide-brand-border text-sm"><Row label="Doanh thu đủ điều kiện sau hoàn tiền" value={commissionMoney(s.eligibleBaseVnd)} /><Row label="Tỷ lệ đã chốt" value={`${new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 2 }).format(s.commissionRateSnapshot * 100)}%`} /><Row label="Hoa hồng kỳ này" value={commissionMoney(s.commissionAmountVnd)} /><Row label="Ngày phát hành" value={commissionDate(s.issuedAtUtc)} /><Row label="Hạn thanh toán" value={noPaymentRequired || isCancelled ? '—' : commissionDate(s.dueAtUtc)} /></dl><p className="mt-4 text-xs text-brand-textSecondary">Áp dụng cho các đơn thanh toán trực tiếp qua kênh payOS của bạn. Số tiền do hệ thống chốt theo bảng đối soát tháng, bạn không cần nhập số tiền chuyển khoản.</p></section>
      {s.calculation ? <CommissionCalculationBreakdown calculation={s.calculation} /> : null}
      {s.commissionAmountVnd > 0 && s.allowedActions.includes('Pay') ? <section className="space-y-4 rounded-2xl border border-brand-border bg-white p-5"><h2 className="font-bold">Thanh toán cho TripMate</h2>
        {mockReady ? <><FeedbackAlert tone="warning">Đang dùng Mock để kiểm thử. Thao tác này không chuyển tiền thật.</FeedbackAlert><ActionButton disabled={busy} onClick={() => setConfirmMock(true)}>Thanh toán thử (Mock)</ActionButton></> : payosCancelled ? <><FeedbackAlert tone="warning">Thanh toán đã bị hủy. Bấm bên dưới để tạo lại liên kết mới.</FeedbackAlert><ActionButton loading={busy} onClick={() => void payForce()}>Thử lại thanh toán</ActionButton></> : checkout ? <><p className="text-sm text-brand-textSecondary">Mở QR/link payOS để thanh toán đúng số tiền. Hệ thống chỉ ghi nhận sau khi nhận xác nhận từ cổng thanh toán.</p><ActionButton loading={busy} onClick={() => void payForce()}>Thanh toán qua payOS</ActionButton><p className="text-xs text-brand-textSecondary">Hiệu lực liên kết: {commissionDateTime(s.payment?.expiresAtUtc)}.</p></> : <><p className="text-sm text-brand-textSecondary">Tạo hoặc sử dụng lại liên kết thanh toán của bảng đối soát này.</p><ActionButton loading={busy} disabled={loading} onClick={() => void pay()}>Thanh toán hoa hồng</ActionButton></>}
      </section> : null}
    </> : null}
    {confirmMock && mockReady ? <LegalModal title="Xác nhận thanh toán thử" onClose={() => { if (!busy) setConfirmMock(false); }} showDismissAction={false}><p className="text-sm">Ghi nhận thanh toán thử {commissionMoney(s!.commissionAmountVnd)} cho bảng đối soát này? Không có tiền thật được chuyển.</p><div className="mt-5 flex justify-end gap-3"><ActionButton variant="outline" disabled={busy} onClick={() => setConfirmMock(false)}>Hủy</ActionButton><ActionButton loading={busy} onClick={() => void pay(true)}>Xác nhận thanh toán thử</ActionButton></div></LegalModal> : null}
  </div></PartnerWorkspaceLayout>;
}

function Row({ label, value }: { label: string; value: string }) { return <div className="flex items-start justify-between gap-4 py-3"><dt className="text-brand-textSecondary">{label}</dt><dd className="text-right font-semibold tabular-nums">{value}</dd></div>; }
