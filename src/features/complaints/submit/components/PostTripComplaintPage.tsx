'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ActionButton } from '@/components/ui/ActionButton';
import { ROUTES } from '@/lib/routes';
import { PartyStaffReviewPanel } from '../../staff-review/PartyStaffReviewPanel';
import { amendPostTripComplaintEvidence, escalateRejectedComplaint, getPostTripComplaintContext, submitPostTripComplaint } from '../services/postTripComplaintApi';
import { MAX_REASON_DETAIL_LENGTH, normalizeComplaintInput, validateComplaintInput, validateEvidenceAddition, type ComplaintValidationErrors } from '../schemas/postTripComplaintValidation';
import { postTripComplaintVi as copy } from '../resources/vi';
import type { ComplaintCategory, PostTripComplaintContext } from '../types/postTripComplaint';
import { PostTripComplaintApiError } from '../types/postTripComplaint';

type State = { kind: 'loading' } | { kind: 'ready'; context: PostTripComplaintContext } | { kind: 'error'; message: string };
function formatDate(value: string): string { return new Intl.DateTimeFormat('vi-VN', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date(value)); }
function formatBytes(value: number): string { return value < 1024 * 1024 ? `${Math.ceil(value / 1024)} KB` : `${(value / (1024 * 1024)).toFixed(1)} MB`; }
function codeMessage(code: string): string {
  if (code === 'complaint.tour_not_ended') return 'Bạn có thể gửi khiếu nại sau khi tour kết thúc.';
  if (code === 'complaint.booking_status_ineligible') return 'Chỉ đơn đặt tour đã xác nhận hoặc đã hoàn thành mới được gửi khiếu nại sau chuyến đi.';
  if (code === 'complaint.not_found' || code === 'NOT_FOUND') return 'Không tìm thấy đơn đặt tour này.';
  if (code === 'complaint.window_closed') return copy.errors.windowClosed;
  if (code === 'complaint.already_exists') return copy.errors.alreadyExists;
  if (code === 'complaint.evidence_limit') return copy.errors.evidenceLimit;
  if (code === 'complaint.evidence_type') return copy.errors.evidenceType;
  if (code === 'complaint.evidence_amendment_unavailable') return copy.errors.evidenceAmendmentUnavailable;
  if (code === 'complaint.invalid_escalation_reason') return 'Vui lòng nhập lý do yêu cầu phân xử (tối đa 1.000 ký tự).';
  if (code === 'complaint.escalation_not_eligible') return 'Khiếu nại này hiện không đủ điều kiện để yêu cầu TripMate phân xử.';
  if (code === 'UNAUTHENTICATED' || code === 'FORBIDDEN' || code === 'complaint.forbidden' || code === 'complaint.unauthorized') return copy.errors.accessDenied;
  return copy.errors.storageUnavailable;
}

function ContextCard({ context }: { context: PostTripComplaintContext }) {
  return <section aria-label="Thông tin đơn đặt tour" className="rounded-2xl border border-brand-border bg-white p-5 shadow-xs">
    <dl className="grid gap-4 text-sm sm:grid-cols-3"><div><dt className="text-xs font-semibold uppercase tracking-wide text-brand-textSecondary">{copy.context.booking}</dt><dd className="mt-1 font-mono font-bold text-brand-textPrimary">{context.bookingCode ?? context.bookingId}</dd></div><div><dt className="text-xs font-semibold uppercase tracking-wide text-brand-textSecondary">Tour</dt><dd className="mt-1 font-semibold text-brand-textPrimary">{context.tourTitle ?? '—'}</dd></div><div><dt className="text-xs font-semibold uppercase tracking-wide text-brand-textSecondary">{copy.context.deadline}</dt><dd className="mt-1 font-semibold text-brand-textPrimary">{formatDate(context.submissionDeadlineUtc)}</dd></div></dl>
  </section>;
}

function EvidenceAmendmentForm({ bookingId, complaint, onCompleted }: { bookingId: string; complaint: NonNullable<PostTripComplaintContext['complaint']>; onCompleted: () => Promise<void> }) {
  const key = useRef<string | null>(null); const [files, setFiles] = useState<File[]>([]); const [notice, setNotice] = useState<string | null>(null); const [error, setError] = useState<string | null>(null); const [submitting, setSubmitting] = useState(false);
  const existing = complaint.evidence.map((file) => ({ size: file.sizeBytes }));
  const onFiles = (event: React.ChangeEvent<HTMLInputElement>) => { const result = validateEvidenceAddition(existing.concat(files), Array.from(event.target.files ?? [])); setFiles((current) => [...current, ...result.accepted]); setError(result.error ? (result.error === 'complaint.evidence_type' ? copy.errors.evidenceType : copy.errors.evidenceLimit) : null); if (result.accepted.length) key.current = null; event.currentTarget.value = ''; };
  const submit = async (event: React.FormEvent) => { event.preventDefault(); if (!files.length) { setError(copy.errors.evidenceLimit); return; } setSubmitting(true); setError(null); setNotice(null); try { key.current ??= crypto.randomUUID(); await amendPostTripComplaintEvidence(bookingId, files, key.current); setNotice(copy.evidenceAmendmentSuccess); await onCompleted(); } catch (cause) { setError(codeMessage(cause instanceof PostTripComplaintApiError ? cause.errorCode : 'complaint.storage_unavailable')); } finally { setSubmitting(false); } };
  return <form onSubmit={submit} className="mt-5 border-t border-emerald-200 pt-5"><fieldset><legend className="font-semibold text-brand-textPrimary">{copy.addEvidence}</legend><p className="mt-1 text-xs text-brand-textSecondary">{copy.evidenceAmendmentHint}</p><input id="complaint-evidence-amendment" type="file" multiple accept="image/jpeg,image/png,image/webp,application/pdf,.jpg,.jpeg,.png,.webp,.pdf" onChange={onFiles} className="sr-only" /><label htmlFor="complaint-evidence-amendment" className="mt-3 inline-flex min-h-11 cursor-pointer items-center rounded-xl border border-brand-border bg-white px-4 text-sm font-semibold text-brand-textPrimary focus-within:ring-2 focus-within:ring-brand-teal/40">{copy.chooseEvidence}</label>{error ? <p role="alert" className="mt-2 text-sm text-error">{error}</p> : null}{notice ? <p role="status" className="mt-2 text-sm text-emerald-800">{notice}</p> : null}{files.length ? <ul className="mt-3 space-y-2">{files.map((file, index) => <li key={`${file.name}-${file.lastModified}-${index}`} className="flex min-h-11 items-center justify-between gap-3 rounded-xl border border-brand-border bg-white px-3 text-sm"><span className="min-w-0 truncate">{file.name} · {formatBytes(file.size)}</span><button type="button" onClick={() => { setFiles((current) => current.filter((_, currentIndex) => currentIndex !== index)); key.current = null; }} className="min-h-11 rounded-lg px-2 text-error focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-error/40">Xóa</button></li>)}</ul> : null}</fieldset><ActionButton type="submit" className="mt-4" loading={submitting}>{submitting ? copy.addingEvidence : copy.addEvidence}</ActionButton></form>;
}

const MAX_ESCALATION_REASON_LENGTH = 1000;

function statusTone(status: string): { card: string; badge: string; hint: string } {
  if (status === 'Approved') {
    return { card: 'border-emerald-200 bg-emerald-50 text-emerald-950', badge: 'bg-emerald-100 text-emerald-900', hint: 'Khiếu nại đã được chấp thuận xử lý hoàn tiền.' };
  }
  if (status === 'Rejected' || status === 'Declined') {
    return { card: 'border-rose-200 bg-rose-50 text-rose-950', badge: 'bg-rose-100 text-rose-900', hint: 'Đơn vị tổ chức tour đã phản hồi từ chối khiếu nại này.' };
  }
  if (status === 'AwaitingStaffReview' || status === 'AwaitingStaffEvidence') {
    return { card: 'border-amber-200 bg-amber-50 text-amber-950', badge: 'bg-amber-100 text-amber-900', hint: 'Hồ sơ đã được chuyển tới nhân viên TripMate để xem xét công tâm.' };
  }
  if (status === 'AwaitingTravelerResponse') {
    return { card: 'border-amber-200 bg-amber-50 text-amber-950', badge: 'bg-amber-100 text-amber-900', hint: 'Đơn vị tổ chức tour đã gửi đề xuất, đang chờ bạn phản hồi.' };
  }
  if (status === 'Expired') {
    return { card: 'border-slate-200 bg-slate-50 text-slate-900', badge: 'bg-slate-200 text-slate-800', hint: 'Hồ sơ đã quá thời hạn xử lý theo quy định.' };
  }
  return { card: 'border-brand-border bg-brand-lightTeal/40 text-brand-textPrimary', badge: 'bg-brand-lightTeal text-brand-teal', hint: 'Hệ thống đã tiếp nhận khiếu nại và chuyển tới đơn vị tổ chức tour.' };
}

function ComplaintTimeline({ status, canEscalateToStaff }: { status: string; canEscalateToStaff?: boolean }) {
  const operatorOnlyRejected = canEscalateToStaff === true && status === 'Rejected';
  const step = status === 'AwaitingOperatorResponse'
    || status === 'AwaitingTravelerResponse'
    || status === 'AwaitingOperatorReconsideration'
    || operatorOnlyRejected
    ? 2
    : 3;
  const steps = ['Đã gửi khiếu nại', 'Nhà tour phản hồi', 'TripMate phân xử'];
  return (
    <ol aria-label="Tiến trình khiếu nại" className="grid grid-cols-3 gap-2 rounded-2xl border border-brand-border bg-white p-3 text-xs shadow-xs sm:p-4">
      {steps.map((label, index) => {
        const number = index + 1;
        const done = number < step
          || (number === step && (status === 'Approved' || status === 'Rejected' || status === 'Declined' || status === 'Expired'));
        const active = number === step && !done;
        return (
          <li key={label} className="flex items-center gap-2">
            <span
              aria-hidden="true"
              className={`flex size-6 shrink-0 items-center justify-center rounded-full font-bold ${
                done ? 'bg-brand-teal text-white' : active ? 'border-2 border-amber-500 bg-amber-50 text-amber-900' : 'bg-slate-100 text-slate-500'
              }`}
            >
              {done ? '✓' : number}
            </span>
            <span className={`font-semibold ${active || done ? 'text-brand-textPrimary' : 'text-brand-textSecondary'}`}>{label}</span>
          </li>
        );
      })}
    </ol>
  );
}

function shouldShowStaffReviewPanel(complaint: NonNullable<PostTripComplaintContext['complaint']>): boolean {
  if (complaint.canEscalateToStaff) return false;
  return ['AwaitingStaffReview', 'AwaitingStaffEvidence', 'Approved', 'Rejected'].includes(complaint.status);
}

function EscalationAppealCard({ complaint, onCompleted }: { complaint: NonNullable<PostTripComplaintContext['complaint']>; onCompleted: () => Promise<void> }) {
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    const trimmed = reason.trim();
    if (!trimmed || trimmed.length > MAX_ESCALATION_REASON_LENGTH) {
      setError('Vui lòng nhập lý do yêu cầu phân xử (tối đa 1.000 ký tự).');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      await escalateRejectedComplaint(complaint.complaintId, trimmed);
      await onCompleted();
    } catch (cause) {
      setError(codeMessage(cause instanceof PostTripComplaintApiError ? cause.errorCode : 'complaint.storage_unavailable'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section aria-label="Yêu cầu TripMate phân xử" className="rounded-2xl border border-amber-300 bg-amber-50 p-5 text-sm text-amber-950 shadow-xs">
      <h2 className="font-bold">Không đồng ý với quyết định từ chối?</h2>
      <p className="mt-1.5 text-xs text-amber-900">
        Bạn có thể yêu cầu nhân viên TripMate xem xét lại chính hồ sơ khiếu nại này (không tạo khiếu nại mới).
      </p>
      <form onSubmit={submit} className="mt-4 space-y-3">
        <div>
          <div className="flex items-center justify-between gap-3">
            <label htmlFor="complaint-escalation-reason" className="text-sm font-semibold text-brand-textPrimary">
              Lý do yêu cầu phân xử <span className="text-error">*</span>
            </label>
            <span className={`text-xs tabular-nums ${reason.trim().length > MAX_ESCALATION_REASON_LENGTH ? 'text-error' : 'text-brand-textSecondary'}`}>
              {reason.trim().length}/{MAX_ESCALATION_REASON_LENGTH} ký tự
            </span>
          </div>
          <textarea
            id="complaint-escalation-reason"
            rows={4}
            maxLength={MAX_ESCALATION_REASON_LENGTH}
            value={reason}
            onChange={(event) => { setReason(event.target.value); setError(null); }}
            placeholder="Nêu rõ vì sao bạn không đồng ý với lý do từ chối và dẫn chứng liên quan…"
            className="mt-1.5 w-full rounded-xl border border-amber-300 bg-white px-3 py-2 text-sm text-brand-textPrimary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-teal/40"
          />
          {error ? <p role="alert" className="mt-1 text-sm text-error">{error}</p> : null}
        </div>
        <div className="flex justify-end">
          <ActionButton type="submit" loading={submitting}>
            {submitting ? 'Đang gửi yêu cầu…' : 'Yêu cầu TripMate phân xử'}
          </ActionButton>
        </div>
      </form>
    </section>
  );
}

function ExistingComplaint({ bookingId, complaint, canAmendEvidence, onCompleted }: { bookingId: string; complaint: NonNullable<PostTripComplaintContext['complaint']>; canAmendEvidence: boolean; onCompleted: () => Promise<void> }) {
  const tone = statusTone(complaint.status);
  const showOperatorDeadline = complaint.status === 'AwaitingOperatorResponse';
  return (
    <section className={`rounded-2xl border p-5 text-sm shadow-xs ${tone.card}`}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="font-bold">Hồ sơ khiếu nại #{complaint.complaintId}</h2>
          <p className="mt-1 text-xs opacity-90">{tone.hint}</p>
        </div>
        <span className={`inline-flex rounded-full px-3 py-1 text-xs font-bold ${tone.badge}`}>
          {copy.statuses[complaint.status] ?? complaint.status}
        </span>
      </div>
      <dl className="mt-4 grid gap-3 sm:grid-cols-2">
        <div><dt className="text-xs font-semibold uppercase opacity-75">{copy.submittedAt}</dt><dd className="mt-0.5 font-medium">{formatDate(complaint.submittedAtUtc)}</dd></div>
        <div><dt className="text-xs font-semibold uppercase opacity-75">{copy.category}</dt><dd className="mt-0.5 font-medium">{copy.categories[complaint.reasonCategory]}</dd></div>
        {showOperatorDeadline ? (
          <div><dt className="text-xs font-semibold uppercase opacity-75">{copy.responseDeadline}</dt><dd className="mt-0.5 font-medium">{formatDate(complaint.responseDeadlineUtc)}</dd></div>
        ) : null}
      </dl>
      <div className="mt-4 rounded-xl bg-white/80 p-3 text-brand-textPrimary">
        <p className="text-xs font-semibold uppercase text-brand-textSecondary">Nội dung khiếu nại của bạn</p>
        <p className="mt-1 whitespace-pre-wrap">{complaint.reasonDetail}</p>
      </div>
      {complaint.rejectionReason ? (
        <div className="mt-3 rounded-xl border border-rose-200 bg-white/90 p-3 text-brand-textPrimary">
          <p className="text-xs font-semibold uppercase text-rose-800">Lý do từ chối của đơn vị tổ chức tour</p>
          <p className="mt-1 whitespace-pre-wrap">{complaint.rejectionReason}</p>
        </div>
      ) : null}
      {complaint.evidence.length > 0 ? <ul aria-label={copy.evidenceList} className="mt-4 space-y-2">{complaint.evidence.map((file) => <li key={file.evidenceId} className="flex min-h-11 items-center justify-between gap-3 rounded-lg bg-white/80 px-3 py-2 text-brand-textPrimary"><span className="min-w-0 truncate">{file.fileName} · {formatBytes(file.sizeBytes)}</span><a href={`/api/v1/traveler/bookings/${encodeURIComponent(bookingId)}/post-trip-complaint/evidence/${encodeURIComponent(file.evidenceId)}/download`} className="shrink-0 rounded-lg px-2 py-1 font-semibold text-brand-teal underline underline-offset-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-teal/40">{copy.downloadEvidence(file.fileName)}</a></li>)}</ul> : null}
      {canAmendEvidence ? <EvidenceAmendmentForm bookingId={bookingId} complaint={complaint} onCompleted={onCompleted} /> : null}
    </section>
  );
}

function ComplaintForm({ bookingId, onCompleted }: { bookingId: string; onCompleted: () => Promise<void> }) {
  const router = useRouter(); const key = useRef<string | null>(null);
  const [category, setCategory] = useState<ComplaintCategory | ''>(''); const [detail, setDetail] = useState(''); const [files, setFiles] = useState<File[]>([]);
  const [errors, setErrors] = useState<ComplaintValidationErrors>({}); const [notice, setNotice] = useState<string | null>(null); const [submitting, setSubmitting] = useState(false);
  const changed = () => { key.current = null; };
  const onFiles = (event: React.ChangeEvent<HTMLInputElement>) => { const added = Array.from(event.target.files ?? []); const result = validateEvidenceAddition(files, added); setFiles((current) => [...current, ...result.accepted]); if (result.error) setErrors((current) => ({ ...current, evidence: result.error === 'complaint.evidence_type' ? 'evidenceType' : 'evidenceLimit' })); else setErrors((current) => ({ ...current, evidence: undefined })); if (added.length) changed(); event.currentTarget.value = ''; };
  const submit = async (event: React.FormEvent) => { event.preventDefault(); const validation = validateComplaintInput({ reasonCategory: category, reasonDetail: detail, evidence: files }); setErrors(validation); setNotice(null); if (Object.keys(validation).length || !category) return; setSubmitting(true); try { const input = normalizeComplaintInput({ reasonCategory: category, reasonDetail: detail, evidence: files }); key.current ??= crypto.randomUUID(); await submitPostTripComplaint(bookingId, input, key.current); setNotice(copy.success); await onCompleted(); } catch (error) { const code = error instanceof PostTripComplaintApiError ? error.errorCode : 'complaint.storage_unavailable'; setNotice(codeMessage(code)); if (code === 'complaint.window_closed' || code === 'complaint.already_exists') await onCompleted(); } finally { setSubmitting(false); } };
  return <form onSubmit={submit} className="space-y-5"><div aria-live="polite" className="sr-only">{submitting ? copy.submitting : notice ?? ''}</div>{notice ? <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-900">{notice}</p> : null}<div><label htmlFor="complaint-category" className="block text-sm font-semibold text-brand-textPrimary">{copy.category} <span className="text-error">*</span></label><select id="complaint-category" value={category} onChange={(event) => { setCategory(event.target.value as ComplaintCategory); changed(); setErrors((current) => ({ ...current, reasonCategory: undefined })); }} aria-invalid={Boolean(errors.reasonCategory)} className="mt-2 min-h-11 w-full rounded-xl border border-brand-border bg-white px-3 text-sm text-brand-textPrimary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-teal/40"><option value="">Chọn lý do</option>{Object.entries(copy.categories).map(([value, label]) => <option value={value} key={value}>{label}</option>)}</select>{errors.reasonCategory ? <p role="alert" className="mt-1 text-sm text-error">{copy.errors.requiredCategory}</p> : null}</div><div><div className="flex items-center justify-between gap-3"><label htmlFor="complaint-detail" className="text-sm font-semibold text-brand-textPrimary">{copy.detail} <span className="text-error">*</span></label><span className={`text-xs ${detail.trim().length > MAX_REASON_DETAIL_LENGTH ? 'text-error' : 'text-brand-textSecondary'}`}>{copy.detailHint(detail.trim().length)}</span></div><textarea id="complaint-detail" rows={6} value={detail} onChange={(event) => { setDetail(event.target.value); changed(); setErrors((current) => ({ ...current, reasonDetail: undefined })); }} aria-invalid={Boolean(errors.reasonDetail)} aria-describedby={errors.reasonDetail ? 'complaint-detail-error' : undefined} className="mt-2 w-full rounded-xl border border-brand-border bg-white px-3 py-3 text-sm text-brand-textPrimary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-teal/40" />{errors.reasonDetail ? <p id="complaint-detail-error" role="alert" className="mt-1 text-sm text-error">{errors.reasonDetail === 'detailTooLong' ? copy.errors.detailTooLong : copy.errors.requiredDetail}</p> : null}</div><fieldset><legend className="text-sm font-semibold text-brand-textPrimary">{copy.evidence}</legend><p className="mt-1 text-xs text-brand-textSecondary">{copy.evidenceHint}</p><input id="complaint-evidence" type="file" multiple accept="image/jpeg,image/png,image/webp,application/pdf,.jpg,.jpeg,.png,.webp,.pdf" onChange={onFiles} className="sr-only" /><label htmlFor="complaint-evidence" className="mt-3 inline-flex min-h-11 cursor-pointer items-center rounded-xl border border-brand-border bg-white px-4 text-sm font-semibold text-brand-textPrimary focus-within:ring-2 focus-within:ring-brand-teal/40">{copy.chooseEvidence}</label>{errors.evidence ? <p role="alert" className="mt-1 text-sm text-error">{errors.evidence === 'evidenceType' ? copy.errors.evidenceType : copy.errors.evidenceLimit}</p> : null}{files.length ? <ul className="mt-3 space-y-2">{files.map((file, index) => <li key={`${file.name}-${file.lastModified}-${index}`} className="flex min-h-11 items-center justify-between gap-3 rounded-xl border border-brand-border bg-white px-3 text-sm"><span className="min-w-0 truncate">{file.name} · {formatBytes(file.size)}</span><button type="button" onClick={() => { setFiles((current) => current.filter((_, currentIndex) => currentIndex !== index)); changed(); }} aria-label={copy.removeEvidence(file.name)} className="min-h-11 rounded-lg px-2 text-error focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-error/40">Xóa</button></li>)}</ul> : null}</fieldset><div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end"><ActionButton type="button" variant="outline" onClick={() => router.push(ROUTES.account.trips)}>{copy.cancel}</ActionButton><ActionButton type="submit" loading={submitting}>{copy.submit}</ActionButton></div></form>;
}

export function PostTripComplaintPage({ bookingId }: { bookingId: string }) {
  const router = useRouter();
  const redirectToSignIn = () => router.replace(`${ROUTES.signIn}?returnUrl=${encodeURIComponent(`/bookings/${bookingId}/complaint`)}`);
  const [state, setState] = useState<State>({ kind: 'loading' });
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const load = async () => { setState({ kind: 'loading' }); try { setState({ kind: 'ready', context: await getPostTripComplaintContext(bookingId) }); } catch (error) { if (error instanceof PostTripComplaintApiError && error.status === 401) { redirectToSignIn(); return; } setState({ kind: 'error', message: codeMessage(error instanceof PostTripComplaintApiError ? error.errorCode : 'complaint.storage_unavailable') }); } };
  useEffect(() => {
    let active = true;
    getPostTripComplaintContext(bookingId)
      .then((context) => { if (active) setState({ kind: 'ready', context }); })
      .catch((error: unknown) => { if (active && error instanceof PostTripComplaintApiError && error.status === 401) { router.replace(`${ROUTES.signIn}?returnUrl=${encodeURIComponent(`/bookings/${bookingId}/complaint`)}`); return; } if (active) setState({ kind: 'error', message: codeMessage(error instanceof PostTripComplaintApiError ? error.errorCode : 'complaint.storage_unavailable') }); });
    return () => { active = false; };
  }, [bookingId, router]);
  const refresh = async (message: string = copy.success) => { setSuccessMessage(message); await load(); };
  return <main className="min-h-screen bg-background px-4 py-8 text-brand-textPrimary sm:px-6 sm:py-12"><div className="mx-auto max-w-3xl"><nav aria-label="Đường dẫn điều hướng" className="mb-5 flex items-center gap-2 text-xs font-semibold text-brand-textSecondary"><Link href={ROUTES.home} className="hover:text-brand-teal hover:underline">Trang chủ</Link><span aria-hidden="true">/</span><Link href={ROUTES.account.trips} className="hover:text-brand-teal hover:underline">Chuyến đi của tôi</Link><span aria-hidden="true">/</span><span className="text-brand-textPrimary">Khiếu nại</span></nav><p className="text-xs font-bold uppercase tracking-[0.18em] text-brand-teal">Quản lý đơn đặt tour</p><h1 className="mt-2 text-2xl font-extrabold sm:text-3xl">{copy.title}</h1><p className="mt-2 text-sm text-brand-textSecondary">{copy.subtitle}</p><div className="mt-7 space-y-5">{successMessage ? <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-900">{successMessage}</p> : null}{state.kind === 'loading' ? <p role="status" className="rounded-2xl border border-brand-border bg-white p-5 text-sm text-brand-textSecondary">{copy.loading}</p> : null}{state.kind === 'error' ? <section role="alert" className="rounded-2xl border border-error/30 bg-error-container p-5"><h2 className="font-bold">{copy.outcomeTitle}</h2><p className="mt-2 text-sm">{state.message}</p><ActionButton type="button" variant="outline" className="mt-4" onClick={() => void load()}>{copy.retry}</ActionButton></section> : null}{state.kind === 'ready' ? <><ContextCard context={state.context} />{state.context.complaint ? <><ComplaintTimeline status={state.context.complaint.status} canEscalateToStaff={state.context.complaint.canEscalateToStaff} /><ExistingComplaint bookingId={bookingId} complaint={state.context.complaint} canAmendEvidence={state.context.canAmendEvidence} onCompleted={() => refresh(copy.evidenceAmendmentSuccess)} />{state.context.complaint.canEscalateToStaff ? <EscalationAppealCard complaint={state.context.complaint} onCompleted={() => refresh('Đã gửi yêu cầu phân xử tới nhân viên TripMate.')} /> : null}{shouldShowStaffReviewPanel(state.context.complaint) ? <PartyStaffReviewPanel key={state.context.complaint.complaintId} complaintId={Number(state.context.complaint.complaintId)} party="Traveler" /> : null}</> : state.context.canSubmit ? <ComplaintForm bookingId={bookingId} onCompleted={refresh} /> : <section role="status" className="rounded-2xl border border-amber-200 bg-warning-container p-5"><h2 className="font-bold">{copy.outcomeTitle}</h2><p className="mt-2 text-sm">{state.context.ineligibilityReason ? codeMessage(state.context.ineligibilityReason) : copy.errors.unavailable}</p></section>}</> : null}</div></div></main>;
}
