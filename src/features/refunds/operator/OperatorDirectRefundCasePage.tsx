'use client';

import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';

import { ActionButton } from '@/components/ui/ActionButton';
import { vietnameseText } from '@/lib/vietnameseText';
import {
  type DirectRefundCase,
  type DirectRefundCaseEnvelope,
  completionLabel,
  formatDt,
  formatVnd,
  parseDirectRefundCaseEnvelope,
  sourceLabel,
} from '@/features/bookings/types/directRefund';
import { ROUTES } from '@/lib/routes';

type PageState =
  | { phase: 'loading' }
  | { phase: 'error'; message: string }
  | { phase: 'ready'; envelope: DirectRefundCaseEnvelope };

type MutationState = 'idle' | 'submitting' | 'error';

function localDateTime(iso: string): string {
  const date = new Date(iso);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
}

function statusBadge(status: DirectRefundCase['status']): { label: string; tone: string } {
  switch (status) {
    case 'AwaitingRecipient':
      return { label: 'Chờ du khách xác nhận tài khoản', tone: 'bg-slate-100 text-slate-700' };
    case 'AwaitingTransfer':
      return { label: 'Tải bằng chứng & báo chuyển khoản', tone: 'bg-amber-100 text-amber-800' };
    case 'AwaitingTravelerConfirmation':
      return { label: 'Chờ du khách xác nhận', tone: 'bg-blue-100 text-blue-800' };
    case 'Disputed':
      return { label: 'Đang tranh chấp — chờ xem xét', tone: 'bg-orange-100 text-orange-800' };
    case 'Completed':
      return { label: 'Hoàn tất', tone: 'bg-emerald-100 text-emerald-800' };
  }
}

function statusDescription(status: DirectRefundCase['status']): string {
  switch (status) {
    case 'AwaitingRecipient':
      return 'Du khách chưa xác nhận tài khoản ngân hàng. Bạn chưa cần làm gì ở bước này.';
    case 'AwaitingTransfer':
      return 'Vui lòng tải bằng chứng chuyển khoản và khai báo thông tin chuyển tiền bên dưới.';
    case 'AwaitingTravelerConfirmation':
      return 'Bạn đã báo chuyển khoản. Đang chờ du khách xác nhận đã nhận tiền (trong 72 giờ).';
    case 'Disputed':
      return 'Du khách đã phản đối khoản chuyển. TripMate đang xem xét hồ sơ.';
    case 'Completed':
      return 'Quy trình hoàn tiền đã hoàn tất.';
  }
}

function Row({ label, value, mono = false }: { label: string; value: string; mono?: boolean }) {
  return (
    <div className="flex items-start justify-between gap-4 px-4 py-3">
      <dt className="text-slate-500">{label}</dt>
      <dd className={`text-right font-semibold text-slate-800 ${mono ? 'font-mono text-xs' : ''}`}>
        {value}
      </dd>
    </div>
  );
}

export function OperatorDirectRefundCasePage({ caseId }: { caseId: string }) {
  const [state, setState] = useState<PageState>({ phase: 'loading' });
  const [mutation, setMutation] = useState<MutationState>('idle');
  const [mutationError, setMutationError] = useState<string | null>(null);
  const [mutationSuccess, setMutationSuccess] = useState<string | null>(null);
  const versionRef = useRef<string | null>(null);

  // Evidence upload state
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [uploadedEvidenceIds, setUploadedEvidenceIds] = useState<number[]>([]);

  // Transfer report state
  const [reportedAmount, setReportedAmount] = useState('');
  const [bankReference, setBankReference] = useState('');
  const [transferDate, setTransferDate] = useState('');

  const load = useCallback(async () => {
    setState({ phase: 'loading' });
    try {
      const res = await fetch(
        `/api/v1/operator/direct-refunds/${encodeURIComponent(caseId)}`,
        { cache: 'no-store' },
      );
      const payload: unknown = await res.json().catch(() => null);
      if (!res.ok || !payload) {
        setState({
          phase: 'error',
          message: res.status === 404 ? 'Không tìm thấy hồ sơ hoàn tiền.' : 'Không thể tải hồ sơ. Vui lòng thử lại.',
        });
        return;
      }
      const inner =
        payload && typeof payload === 'object' && 'data' in payload
          ? (payload as { data: unknown }).data
          : payload;
      const envelope = parseDirectRefundCaseEnvelope({ serverNowUtc: new Date().toISOString(), case: inner });
      versionRef.current = envelope.case.rowVersion;
      const previous = envelope.case.pendingTransfer;
      if (previous && envelope.case.allowedActions.includes('ReportTransfer')) {
        setReportedAmount(String(previous.reportedAmountVnd));
        setBankReference(previous.bankReference);
        setTransferDate(localDateTime(previous.actualTransferredAtUtc));
      }
      setState({ phase: 'ready', envelope });
    } catch {
      setState({ phase: 'error', message: 'Không thể tải hồ sơ. Vui lòng kiểm tra kết nối mạng.' });
    }
  }, [caseId]);

  useEffect(() => {
    const timer = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  async function uploadEvidence() {
    if (!selectedFile) return;
    if (uploadedEvidenceIds.length >= 3) {
      setMutationError('Chỉ được tải tối đa 3 tệp bằng chứng.');
      return;
    }
    setMutation('submitting');
    setMutationError(null);
    setMutationSuccess(null);
    try {
      const form = new FormData();
      form.append('file', selectedFile);
      const res = await fetch(
        `/api/v1/operator/direct-refunds/${encodeURIComponent(caseId)}/evidence`,
        { method: 'POST', body: form, credentials: 'same-origin' },
      );
      const body: unknown = await res.json().catch(() => null);
      if (!res.ok) {
        const raw422 = body as Record<string, unknown> | null;
        const detail = vietnameseText(raw422?.['detail']) ?? vietnameseText(raw422?.['title']);
        setMutation('error');
        setMutationError(
          detail !== undefined
            ? detail
            : res.status === 422
              ? 'Máy chủ từ chối tệp (kiểm tra định dạng và dung lượng: tối đa 5 MB, PDF/JPG/PNG).'
              : 'Không thể tải bằng chứng lên. Vui lòng thử lại.',
        );
        return;
      }
      // BE returns { evidenceId: 123 } (UploadDirectRefundEvidenceResponse); handle wrapped too
      const raw = body as Record<string, unknown> | null;
      const evidenceId: unknown =
        raw?.['evidenceId'] ?? (raw?.['data'] as Record<string, unknown> | undefined)?.['evidenceId'];
      if (typeof evidenceId === 'number' && Number.isSafeInteger(evidenceId)) {
        setUploadedEvidenceIds((prev) => [...prev, evidenceId]);
      }
      setSelectedFile(null);
      setMutation('idle');
      setMutationSuccess('Đã tải bằng chứng. Kiểm tra thông tin chuyển khoản rồi gửi báo cáo.');
    } catch {
      setMutation('error');
      setMutationError('Lỗi kết nối mạng. Vui lòng thử lại.');
    }
  }

  async function reportTransfer(refundAmountVnd: number) {
    const amount = Number(reportedAmount);
    if (!Number.isFinite(amount) || amount <= 0) {
      setMutationError('Vui lòng nhập số tiền chuyển hợp lệ.');
      return;
    }
    if (amount > refundAmountVnd) {
      setMutationError(`Số tiền không được vượt quá khoản cần hoàn (${formatVnd(refundAmountVnd)}).`);
      return;
    }
    if (!bankReference.trim()) {
      setMutationError('Vui lòng nhập mã giao dịch ngân hàng.');
      return;
    }
    if (!transferDate) {
      setMutationError('Vui lòng nhập thời điểm chuyển khoản.');
      return;
    }
    if (new Date(transferDate) > new Date()) {
      setMutationError('Thời điểm chuyển khoản không được ở tương lai.');
      return;
    }
    if (uploadedEvidenceIds.length === 0) {
      setMutationError('Vui lòng tải lên ít nhất một tệp bằng chứng trước.');
      return;
    }
    setMutation('submitting');
    setMutationError(null);
    setMutationSuccess(null);
    try {
      const res = await fetch(
        `/api/v1/operator/direct-refunds/${encodeURIComponent(caseId)}/transfers`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'same-origin',
          body: JSON.stringify({
            reportedAmountVnd: amount,
            bankReference: bankReference.trim(),
            actualTransferredAtUtc: new Date(transferDate).toISOString(),
            evidenceIds: uploadedEvidenceIds,
            expectedVersion: versionRef.current,
          }),
        },
      );
      if (!res.ok) {
        const err: unknown = await res.json().catch(() => null);
        const code =
          err && typeof err === 'object' && 'errorCode' in err
            ? String((err as { errorCode: unknown }).errorCode)
            : 'ERROR';
        setMutation('error');
        setMutationError(
          code === 'VERSION_CONFLICT'
            ? 'Hồ sơ vừa được cập nhật. Đang tải lại…'
            : 'Không thể báo chuyển khoản. Vui lòng thử lại.',
        );
        if (code === 'VERSION_CONFLICT') setTimeout(() => void load(), 1500);
        return;
      }
      setMutation('idle');
      setMutationSuccess('Đã báo chuyển khoản. Đang chờ du khách xác nhận.');
      setUploadedEvidenceIds([]);
      setReportedAmount('');
      setBankReference('');
      setTransferDate('');
      await load();
    } catch {
      setMutation('error');
      setMutationError('Lỗi kết nối mạng. Vui lòng thử lại.');
    }
  }

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div>
        <Link
          href={ROUTES.partner.refunds}
          className="text-sm font-semibold text-[#174B4A]"
        >
          ← Quay lại danh sách hoàn tiền
        </Link>
        <h1 className="mt-2 text-2xl font-bold text-[#1C2928]">Hồ sơ hoàn tiền trực tiếp</h1>
        <p className="text-sm text-slate-500">Hồ sơ #{caseId}</p>
      </div>

      {state.phase === 'loading' && (
        <p className="py-12 text-center text-sm text-slate-500">Đang tải…</p>
      )}

      {state.phase === 'error' && (
        <div className="rounded-2xl border border-rose-200 bg-white p-6 text-center shadow-sm">
          <p className="text-sm text-rose-700">{state.message}</p>
          <button
            type="button"
            onClick={() => void load()}
            className="mt-4 rounded-xl bg-[#174B4A] px-4 py-2 text-sm font-bold text-white"
          >
            Thử lại
          </button>
        </div>
      )}

      {state.phase === 'ready' && (() => {
        const { case: c } = state.envelope;
        const badge = statusBadge(c.status);
        return (
          <div className="space-y-4">
            {/* Status card */}
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Đơn đặt tour</p>
                  <p className="mt-1 font-mono text-lg font-bold text-[#1C2928]">{c.bookingCode}</p>
                </div>
                <span className={`rounded-full px-3 py-1 text-xs font-bold ${badge.tone}`}>
                  {badge.label}
                </span>
              </div>
              <p className="mt-3 text-sm text-slate-600">{statusDescription(c.status)}</p>
            </div>

            {/* Core details */}
            <div className="rounded-2xl border border-slate-200 bg-white shadow-sm">
              <dl className="divide-y divide-slate-100 text-sm">
                <Row label="Số tiền hoàn" value={formatVnd(c.refundAmountVnd)} />
                <Row label="Lý do" value={sourceLabel(c.sourceType)} />
                <Row label="Mở lúc" value={formatDt(c.createdAtUtc)} />
                {c.transferDeadlineAtUtc && (
                  <Row label="Hạn chuyển khoản" value={formatDt(c.transferDeadlineAtUtc)} />
                )}
                {c.completedAtUtc && (
                  <Row label="Hoàn tất lúc" value={formatDt(c.completedAtUtc)} />
                )}
                {c.completionMethod && (
                  <Row label="Cách đóng hồ sơ" value={completionLabel(c.completionMethod)} />
                )}
              </dl>
            </div>

            {/* Traveler bank account (shown once confirmed) */}
            {c.recipientBankCode && (
              <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-sm">
                <p className="font-semibold text-emerald-900">Tài khoản ngân hàng của du khách</p>
                <dl className="mt-2 space-y-1">
                  <Row label="Ngân hàng" value={c.recipientBankCode} />
                  {(c.recipientAccountNumber || c.recipientAccountNumberMasked) && (
                    <Row label="Số tài khoản" value={c.recipientAccountNumber || c.recipientAccountNumberMasked || "—"} mono />
                  )}
                  {c.recipientAccountHolder && (
                    <Row label="Chủ tài khoản" value={c.recipientAccountHolder} />
                  )}
                </dl>
              </div>
            )}

            {/* Pending transfer info */}
            {c.pendingTransfer && (
              <div className="rounded-2xl border border-blue-200 bg-blue-50 p-4 text-sm space-y-2">
                <p className="font-semibold text-blue-900">Đã báo chuyển khoản</p>
                <dl className="space-y-1">
                  <Row label="Số tiền" value={formatVnd(c.pendingTransfer.reportedAmountVnd)} />
                  <Row label="Mã giao dịch" value={c.pendingTransfer.bankReference} mono />
                  <Row label="Chuyển lúc" value={formatDt(c.pendingTransfer.actualTransferredAtUtc)} />
                  <Row label="Hạn xác nhận" value={formatDt(c.pendingTransfer.confirmationDeadlineAtUtc)} />
                </dl>
                {c.pendingTransfer.evidence.length > 0 && (
                  <p className="text-xs text-blue-700">
                    Đính kèm {c.pendingTransfer.evidence.length} tệp bằng chứng.
                  </p>
                )}
              </div>
            )}

            {/* Mutation feedback */}
            {mutationError && (
              <p className="rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-800">{mutationError}</p>
            )}
            {mutationSuccess && (
              <p className="rounded-xl bg-emerald-50 px-4 py-3 text-sm text-emerald-800">{mutationSuccess}</p>
            )}

            {/* AwaitingTransfer: upload evidence + report transfer */}
            {c.allowedActions.includes('UploadEvidence') && (
              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-4">
                <h2 className="font-semibold text-[#1C2928]">1. Tải bằng chứng chuyển khoản</h2>
                <p className="text-sm text-slate-500">
                  Tải ảnh chụp hoặc PDF xác nhận chuyển khoản (tối đa 5 MB, PDF/JPG/PNG).
                </p>

                {uploadedEvidenceIds.length > 0 && (
                  <div className="rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-800">
                    Đã tải {uploadedEvidenceIds.length} tệp cho báo cáo này.
                  </div>
                )}

                <div className="flex items-center gap-3">
                  <input
                    type="file"
                    accept=".pdf,.jpg,.jpeg,.png"
                    onChange={(e) => setSelectedFile(e.target.files?.[0] ?? null)}
                    className="text-sm text-slate-600 file:mr-3 file:rounded-lg file:border-0 file:bg-[#174B4A] file:px-3 file:py-1.5 file:text-sm file:font-semibold file:text-white"
                  />
                  <ActionButton
                    type="button"
                    variant="secondary"
                    disabled={!selectedFile || mutation === 'submitting'}
                    onClick={() => void uploadEvidence()}
                  >
                    {mutation === 'submitting' ? 'Đang tải lên…' : 'Tải lên'}
                  </ActionButton>
                </div>
              </div>
            )}

            {c.allowedActions.includes('ReportTransfer') && (
              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-4">
                <h2 className="font-semibold text-[#1C2928]">2. Báo chuyển khoản</h2>

                <label className="block">
                  <span className="text-xs text-slate-500">
                    Số tiền đã chuyển (VNĐ) — tối đa {formatVnd(c.refundAmountVnd)}
                  </span>
                  <input
                    type="number"
                    min="1"
                    max={c.refundAmountVnd}
                    value={reportedAmount}
                    onChange={(e) => setReportedAmount(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#174B4A]"
                    placeholder={String(c.refundAmountVnd)}
                  />
                  {reportedAmount && Number(reportedAmount) > c.refundAmountVnd && (
                    <p className="mt-1 text-xs text-rose-600">Không được vượt quá {formatVnd(c.refundAmountVnd)}</p>
                  )}
                </label>

                <label className="block">
                  <span className="text-xs text-slate-500">Mã giao dịch ngân hàng</span>
                  <input
                    type="text"
                    value={bankReference}
                    onChange={(e) => setBankReference(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm focus:outline-none focus:ring-2 focus:ring-[#174B4A]"
                    placeholder="FT26330123456"
                    maxLength={200}
                  />
                </label>

                <label className="block">
                  <span className="text-xs text-slate-500">Ngày giờ chuyển khoản (không được ở tương lai)</span>
                  <input
                    type="datetime-local"
                    value={transferDate}
                    max={localDateTime(new Date().toISOString())}
                    onChange={(e) => setTransferDate(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#174B4A]"
                  />
                </label>

                <ActionButton
                  type="button"
                  variant="primary"
                  disabled={mutation === 'submitting' || uploadedEvidenceIds.length === 0}
                  onClick={() => void reportTransfer(c.refundAmountVnd)}
                >
                  {mutation === 'submitting' ? 'Đang gửi…' : 'Báo chuyển khoản'}
                </ActionButton>

                {uploadedEvidenceIds.length === 0 && (
                  <p className="text-xs text-amber-700">Tải lên ít nhất một tệp bằng chứng trước khi báo.</p>
                )}
              </div>
            )}
          </div>
        );
      })()}
    </div>
  );
}
