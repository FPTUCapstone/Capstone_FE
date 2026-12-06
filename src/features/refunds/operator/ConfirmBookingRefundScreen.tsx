'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';

import { PageHeader } from '@/components/layout/PageHeader';
import { FeedbackAlert } from '@/components/ui/FeedbackAlert';
import { ROUTES } from '@/lib/routes';
import { formatVnd, validateReturnReference, type RefundDetail } from '../types/refundLifecycle';
import { confirmOperatorRefund, fetchOperatorRefundDetail, reportOperatorRefundReturn, RefundsOperatorError } from './refundsOperatorService';
import { formatOperatorDate, formatOperatorDateTime, OPERATOR_REFUND_STATUS_LABELS } from './refundVi';

type LoadState = 'loading' | 'ready' | 'forbidden' | 'unavailable';

/** UC-42: confirm the refund first. A transfer reference is required only for a non-zero operator
 * return share, and every action re-fetches the committed state. */
export function ConfirmBookingRefundScreen({ refundId }: { refundId: number }) {
  const { replace } = useRouter();
  const [detail, setDetail] = useState<RefundDetail | null>(null);
  const [state, setState] = useState<LoadState>('loading');
  const [reloadToken, setReloadToken] = useState(0);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [returnReference, setReturnReference] = useState('');
  const [referenceInvalid, setReferenceInvalid] = useState(false);
  const [submittingReturn, setSubmittingReturn] = useState(false);
  const inFlight = useRef(false);

  useEffect(() => {
    const controller = new AbortController();
    fetchOperatorRefundDetail(refundId, controller.signal)
      .then((response) => {
        if (controller.signal.aborted) return;
        setDetail(response);
        setState('ready');
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted || (error instanceof DOMException && error.name === 'AbortError')) return;
        if (error instanceof RefundsOperatorError && error.status === 401) {
          replace(`${ROUTES.signIn}?returnUrl=${encodeURIComponent(ROUTES.partner.bookings)}`);
          return;
        }
        setState(error instanceof RefundsOperatorError && error.status === 403 ? 'forbidden' : 'unavailable');
      });
    return () => controller.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [refundId, reloadToken]);

  function reload(message?: string) {
    setActionError(null);
    setSuccessMessage(message ?? null);
    setReloadToken((value) => value + 1);
  }

  function messageFor(error: unknown): string {
    if (error instanceof RefundsOperatorError) {
      if (error.errorCode === 'refund.request_not_pending') return 'Yêu cầu hoàn tiền này không còn chờ bạn xác nhận.';
      if (error.errorCode === 'refund.operator_not_owner') return 'Bạn không có quyền sử dụng chức năng này.';
      if (error.errorCode === 'refund.return_reference_required') return 'Vui lòng nhập mã tham chiếu chuyển khoản.';
      if (error.errorCode === 'refund.payment_not_verified') return 'Khoản hoàn tiền này đang được đội ngũ TripMate đối chiếu; hiện bạn chưa cần thao tác gì.';
    }
    return 'Không thể hoàn tất yêu cầu. Vui lòng thử lại.';
  }

  async function handleConfirmRefund() {
    if (inFlight.current) return;
    inFlight.current = true;
    setConfirming(true);
    setActionError(null);
    try {
      await confirmOperatorRefund(refundId);
      reload('Đã xác nhận hoàn tiền. Sau khi chuyển đủ số tiền yêu cầu cho TripMate, hãy gửi mã tham chiếu chuyển khoản.');
    } catch (error) {
      setActionError(messageFor(error));
    } finally {
      inFlight.current = false;
      setConfirming(false);
    }
  }

  async function handleConfirmReturn(event: React.FormEvent) {
    event.preventDefault();
    if (inFlight.current) return;

    const validated = validateReturnReference(returnReference);
    if (!validated.ok) {
      setReferenceInvalid(true);
      return;
    }

    inFlight.current = true;
    setSubmittingReturn(true);
    setReferenceInvalid(false);
    setActionError(null);
    try {
      await reportOperatorRefundReturn(refundId, validated.value);
      reload('Đã gửi mã tham chiếu chuyển khoản.');
    } catch (error) {
      setActionError(messageFor(error));
    } finally {
      inFlight.current = false;
      setSubmittingReturn(false);
    }
  }

  return (
    <main className="mx-auto w-full max-w-3xl px-4 py-5 text-[#1C2928] md:px-8">
      <PageHeader
        className="mb-6"
        eyebrow="Quản lý đơn đặt tour"
        title="Xác nhận hoàn tiền đơn đặt tour"
        description="Xác nhận hoàn tiền; nếu phần bạn phải chuyển hoàn lớn hơn 0, hãy báo giao dịch sau khi đã chuyển cho TripMate."
      />

      {state === 'loading' ? <div role="status" className={panel}>Đang tải chi tiết hoàn tiền…</div> : null}
      {state === 'forbidden' ? (
        <FeedbackAlert tone="error" title="Không có quyền truy cập">
          Bạn không có quyền sử dụng chức năng này.
        </FeedbackAlert>
      ) : null}
      {state === 'unavailable' ? (
        <FeedbackAlert tone="error" title="Không tải được yêu cầu hoàn tiền này">
          <p>Vui lòng kiểm tra kết nối rồi thử lại.</p>
          <button type="button" onClick={() => reload()} className="mt-2 rounded-lg border border-current px-3 py-1 font-bold">
            Thử lại
          </button>
        </FeedbackAlert>
      ) : null}

      {state === 'ready' && detail ? <RefundDetailView detail={detail} /> : null}

      {successMessage ? (
        <div role="status" className="mt-4">
          <FeedbackAlert tone="success">{successMessage}</FeedbackAlert>
        </div>
      ) : null}
      {actionError ? (
        <div role="alert" className="mt-4">
          <FeedbackAlert tone="error">{actionError}</FeedbackAlert>
        </div>
      ) : null}

      {state === 'ready' && detail && detail.status === 'PendingOperatorConfirmation' ? (
        <div className="mt-6 flex flex-wrap gap-3">
          <button type="button" disabled={confirming} onClick={() => void handleConfirmRefund()} className={actionButton}>
            {confirming ? 'Đang xác nhận…' : 'Xác nhận hoàn tiền'}
          </button>
        </div>
      ) : null}

      {state === 'ready' && detail && detail.operatorReturnShare > 0 && detail.status !== 'PendingOperatorConfirmation' ? (
        <ReturnArea
          detail={detail}
          returnReference={returnReference}
          setReturnReference={setReturnReference}
          referenceInvalid={referenceInvalid}
          setReferenceInvalid={setReferenceInvalid}
          submitting={submittingReturn}
          onSubmit={handleConfirmReturn}
        />
      ) : null}

      <div className="mt-8 border-t border-[#DCE2DD] pt-4">
        <a href={ROUTES.partner.bookings} className="text-sm font-bold text-[#174B4A] hover:text-[#103B39] hover:underline">
          ← Quay lại
        </a>
      </div>
    </main>
  );
}

function RefundDetailView({ detail }: { detail: RefundDetail }) {
  return (
    <>
      <section className="mb-5 grid gap-3 rounded-2xl border border-[#DCE2DD] bg-white p-5 shadow-xs sm:grid-cols-3">
        <SummaryField label="Mã đặt tour" value={detail.bookingCode} />
        <SummaryField label="Tên tour" value={detail.tourName} />
        <SummaryField label="Ngày khởi hành" value={formatOperatorDate(detail.departureDate)} />
        <SummaryField label="Số tiền đã thanh toán" value={formatVnd(detail.paidAmount)} />
        <SummaryField label="Mã hủy / khiếu nại" value={detail.referenceCode ?? 'Chưa có'} />
      </section>

      <section className="mb-5 grid gap-3 rounded-2xl border border-[#DCE2DD] bg-white p-5 shadow-xs sm:grid-cols-3">
        <SummaryField label="Số tiền hoàn" value={formatVnd(detail.refundAmount)} />
        <SummaryField label="Phần của đơn vị tổ chức tour" value={formatVnd(detail.operatorReturnShare)} />
        <SummaryField label="Hạn chuyển hoàn" value={detail.returnDeadlineAtUtc ? formatOperatorDateTime(detail.returnDeadlineAtUtc) : 'Không áp dụng'} />
        <SummaryField label="Mã chuyển hoàn" value={detail.returnReference ?? 'Chưa báo'} />
        <SummaryField label="Trạng thái" value={<Badge status={detail.status} />} />
      </section>

      {detail.status === 'Reconciliation' ? (
        <FeedbackAlert tone="warning" title="Đang đối chiếu">
          Khoản hoàn tiền này đang được đội ngũ TripMate đối chiếu; hiện bạn chưa cần thao tác gì.
        </FeedbackAlert>
      ) : null}
    </>
  );
}

function ReturnArea({
  detail,
  returnReference,
  setReturnReference,
  referenceInvalid,
  setReferenceInvalid,
  submitting,
  onSubmit,
}: {
  detail: RefundDetail;
  returnReference: string;
  setReturnReference: (value: string) => void;
  referenceInvalid: boolean;
  setReferenceInvalid: (value: boolean) => void;
  submitting: boolean;
  onSubmit: (event: React.FormEvent) => void;
}) {
  const editable = detail.status === 'AwaitingPartnerReturn';
  if (!editable) {
    return (
      <section className="mt-6 rounded-2xl border border-[#DCE2DD] bg-white p-6 shadow-xs">
        <p className="text-xs font-bold uppercase tracking-wide text-[#5B6E69]">Mã tham chiếu chuyển khoản</p>
        <p className="mt-1 text-sm font-bold text-[#1C2928]">{detail.returnReference ?? 'Chưa báo'}</p>
        {detail.returnReportedAtUtc ? (
          <p className="mt-1 text-xs text-[#5B6E69]">Đã báo lúc {formatOperatorDateTime(detail.returnReportedAtUtc)}</p>
        ) : null}
      </section>
    );
  }

  return (
    <form onSubmit={onSubmit} noValidate className="mt-6 rounded-2xl border border-[#DCE2DD] bg-white p-6 shadow-xs">
      <label htmlFor="return-reference" className="block text-xs font-bold uppercase tracking-wide text-[#5B6E69]">
        Mã tham chiếu chuyển khoản
      </label>
      <input
        id="return-reference"
        type="text"
        value={returnReference}
        aria-invalid={referenceInvalid}
        aria-describedby={referenceInvalid ? 'return-reference-error' : undefined}
        onChange={(event) => {
          setReturnReference(event.target.value);
          if (referenceInvalid) setReferenceInvalid(false);
        }}
        className="mt-1.5 w-full rounded-xl border border-[#DCE2DD] bg-[#F7F5EF]/60 px-3 py-2.5 text-sm text-[#1C2928] outline-none transition focus:bg-white focus-visible:border-[#174B4A] focus-visible:ring-2 focus-visible:ring-[#174B4A]/20"
      />
      {referenceInvalid ? (
        <p id="return-reference-error" role="alert" className="mt-2 text-xs font-semibold text-[#8c1030]">
          Vui lòng nhập mã tham chiếu chuyển khoản.
        </p>
      ) : null}
      <button
        type="submit"
        disabled={submitting}
        className="mt-4 inline-flex items-center justify-center gap-2 rounded-xl bg-[#103B39] px-5 py-2.5 text-xs font-bold text-white shadow-xs transition hover:bg-[#174B4A] disabled:cursor-not-allowed disabled:opacity-50"
      >
        {submitting ? 'Đang gửi…' : 'Xác nhận đã chuyển hoàn'}
      </button>
    </form>
  );
}

const panel = 'rounded-2xl border border-[#DCE2DD] bg-white p-8 text-center text-[#5B6E69]';
const actionButton = 'rounded-xl border border-[#174B4A] bg-white px-4 py-2 text-xs font-bold text-[#174B4A] transition hover:bg-[#E8F0EA] disabled:cursor-not-allowed disabled:opacity-50';
function SummaryField({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="rounded-xl border border-[#ECEEEB] bg-[#F7F5EF]/60 px-4 py-3">
      <p className="text-xs font-semibold uppercase tracking-wide text-[#5B6E69]">{label}</p>
      <p className="mt-1 text-sm font-bold text-[#1C2928]">{value}</p>
    </div>
  );
}

function Badge({ status }: { status: RefundDetail['status'] }) {
  return <span className="inline-flex rounded-full border border-[#CBE0D4] bg-[#E8F0EA] px-2.5 py-0.5 text-xs font-bold text-[#103B39]">{OPERATOR_REFUND_STATUS_LABELS[status]}</span>;
}
