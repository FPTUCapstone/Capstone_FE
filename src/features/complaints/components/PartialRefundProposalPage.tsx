"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";

import { ActionButton } from "@/components/ui/ActionButton";
import { FeedbackAlert } from "@/components/ui/FeedbackAlert";
import { useWebSession } from "@/features/auth/session/useWebSession";
import { ROUTES } from "@/lib/routes";
import { PartyStaffReviewPanel } from "../staff-review/PartyStaffReviewPanel";

import {
  PARTIAL_REFUND_ERROR_CODES as CODES,
  partialRefundMessages as MSG,
} from "../resources/partialRefundMessages";

type Decision = "Accept" | "CounterOffer" | "Decline";

type PartialRefundProposal = {
  complaintId: number;
  bookingId: number;
  bookingCode: string;
  proposedAmount: number;
  responseDeadlineUtc: string;
  status: string;
  canRespond: boolean;
  proposalReason?: string | null;
  round?: number;
  canCounterOffer?: boolean;
  canDeclineFinally?: boolean;
  refundableAmount?: number;
};

type SubmittedCounterOffer = {
  amount: number;
  reason: string;
};

type Notice = { tone: "success" | "error"; text: string };

type FetchResult =
  | { kind: "ok"; proposal: PartialRefundProposal }
  | { kind: "unauthenticated" }
  | { kind: "error"; text: string };

type StatusPresentation = {
  label: string;
  badgeClass: string;
  bannerClass: string;
  description: string;
  showClosedAlert: boolean;
  stepIndex: number;
};

function formatVnd(amount: number) {
  return new Intl.NumberFormat("vi-VN", {
    style: "currency",
    currency: "VND",
    maximumFractionDigits: 0,
  }).format(amount);
}

function formatDeadline(iso: string) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "—";
  const formatted = new Intl.DateTimeFormat("vi-VN", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    timeZone: "Asia/Ho_Chi_Minh",
  }).format(date);
  return `${formatted} (giờ VN)`;
}

function roundNumber(proposal: PartialRefundProposal): number {
  return proposal.round === 2 ? 2 : 1;
}

function roundDetailLabel(proposal: PartialRefundProposal): string {
  const round = roundNumber(proposal);
  if (proposal.status === "AwaitingOperatorReconsideration") {
    return "Vòng 1 / 2 · Đã gửi phản đề xuất";
  }
  if (proposal.status === "Approved") {
    return `Vòng ${round} / 2 · Đã chốt`;
  }
  if (proposal.status === "AwaitingStaffReview" || proposal.status === "AwaitingStaffEvidence") {
    return `Vòng ${round} / 2 · Đã chuyển nhân viên`;
  }
  if (proposal.status === "AwaitingTravelerResponse" && !proposal.canRespond) {
    return `Vòng ${round} / 2 · Đã quá hạn`;
  }
  if (proposal.status === "Declined" || proposal.status === "Expired" || proposal.status === "Rejected") {
    return `Vòng ${round} / 2 · Đã kết thúc`;
  }
  return round === 2 ? "Vòng 2 / 2 · Đề xuất cuối" : "Vòng 1 / 2 · Còn 1 lượt phản đề xuất";
}

function statusCopy(proposal: PartialRefundProposal): StatusPresentation {
  const round = roundNumber(proposal);

  if (proposal.status === "AwaitingTravelerResponse" && !proposal.canRespond) {
    return {
      label: "Quá hạn phản hồi",
      badgeClass: "bg-[#FDECEF] text-[#BE123C]",
      bannerClass: "border-amber-400 bg-[#FFF7ED]",
      description:
        "Đã qua thời hạn 72 giờ phản hồi của bạn. Đề xuất không còn có thể trả lời và khiếu nại sẽ được xử lý theo hợp đồng hợp tác.",
      showClosedAlert: true,
      stepIndex: 3,
    };
  }

  switch (proposal.status) {
    case "AwaitingTravelerResponse":
      return {
        label: round === 2 ? "Chờ phản hồi (Vòng 2 — Đề xuất cuối)" : "Chờ phản hồi của bạn (Vòng 1/2)",
        badgeClass: "bg-[#FEF3E2] text-[#B45309]",
        bannerClass: "border-amber-400 bg-[#FFFBF2]",
        description:
          round === 2
            ? "Đơn vị tổ chức tour đã gửi đề xuất hoàn tiền cuối cùng. Bạn có thể chấp nhận hoặc từ chối để chuyển nhân viên TripMate xem xét."
            : "Đơn vị tổ chức tour đề xuất hoàn một phần chi phí cho khiếu nại của bạn. Hãy chấp nhận hoặc gửi 1 lần đề xuất mức khác trước hạn phản hồi.",
        showClosedAlert: false,
        stepIndex: round === 2 ? 2 : 0,
      };
    case "AwaitingOperatorReconsideration":
      return {
        label: "Chờ đơn vị tổ chức tour xem xét lại",
        badgeClass: "bg-sky-100 text-sky-800",
        bannerClass: "border-sky-400 bg-sky-50/70",
        description:
          "Đề xuất mức hoàn tiền khác của bạn đã được gửi. Đơn vị tổ chức tour có 72 giờ để xem xét và phản hồi đề xuất cuối cùng (Vòng 2).",
        showClosedAlert: false,
        stepIndex: 1,
      };
    case "Approved":
      return {
        label: "Đã duyệt hoàn tiền",
        badgeClass: "bg-[#E6F7F0] text-[#047857]",
        bannerClass: "border-[#0E9F6E] bg-[#ECFDF5]",
        description: `Bạn đã chấp nhận khoản hoàn tiền ${formatVnd(proposal.proposedAmount)}. Khoản tiền sẽ được chi trả sau khi đơn vị tổ chức tour xác nhận yêu cầu hoàn tiền.`,
        showClosedAlert: false,
        stepIndex: 3,
      };
    case "AwaitingStaffReview":
      return {
        label: "Chờ nhân viên xem xét",
        badgeClass: "bg-[#FEF3E2] text-[#B45309]",
        bannerClass: "border-[#D97706] bg-[#FFFBF2]",
        description:
          "Thương lượng 2 vòng kết thúc chưa đạt thỏa thuận. Nhân viên TripMate sẽ xem xét hồ sơ và căn cứ hợp đồng trước khi ra quyết định. Chưa có khoản hoàn nào được chốt.",
        showClosedAlert: false,
        stepIndex: 3,
      };
    case "AwaitingStaffEvidence":
      return {
        label: "Chờ bổ sung bằng chứng",
        badgeClass: "bg-[#FEF3E2] text-[#B45309]",
        bannerClass: "border-[#D97706] bg-[#FFFBF2]",
        description:
          "Nhân viên TripMate yêu cầu bổ sung thêm bằng chứng. Khiếu nại vẫn đang mở — hãy xem yêu cầu bên dưới.",
        showClosedAlert: false,
        stepIndex: 3,
      };
    case "Declined":
      return {
        label: "Đã từ chối",
        badgeClass: "bg-slate-200 text-slate-700",
        bannerClass: "border-slate-300 bg-slate-50",
        description: "Đề xuất đã kết thúc. Khiếu nại được xử lý theo hợp đồng hợp tác.",
        showClosedAlert: true,
        stepIndex: 3,
      };
    case "Expired":
      return {
        label: "Đã hết hạn",
        badgeClass: "bg-slate-200 text-slate-700",
        bannerClass: "border-slate-300 bg-slate-50",
        description: "Thời hạn xử lý đề xuất đã kết thúc. Khiếu nại được xử lý theo hợp đồng hợp tác.",
        showClosedAlert: true,
        stepIndex: 3,
      };
    case "Rejected":
      return {
        label: "Bị từ chối",
        badgeClass: "bg-slate-200 text-slate-700",
        bannerClass: "border-slate-300 bg-slate-50",
        description: "Đơn vị tổ chức tour đã từ chối khiếu nại này. Khiếu nại được xử lý theo hợp đồng hợp tác.",
        showClosedAlert: true,
        stepIndex: 3,
      };
    case "AwaitingOperatorResponse":
      return {
        label: "Chờ đơn vị tổ chức tour",
        badgeClass: "bg-sky-100 text-sky-800",
        bannerClass: "border-sky-300 bg-sky-50/70",
        description: "Đơn vị tổ chức tour chưa phản hồi khiếu nại này.",
        showClosedAlert: false,
        stepIndex: 0,
      };
    default:
      return {
        label: "Đã đóng",
        badgeClass: "bg-slate-200 text-slate-700",
        bannerClass: "border-slate-300 bg-slate-50",
        description: "Đề xuất này không còn có thể trả lời.",
        showClosedAlert: true,
        stepIndex: 3,
      };
  }
}

function nextStepDescription(proposal: PartialRefundProposal): string {
  switch (proposal.status) {
    case "Approved":
      return "Yêu cầu hoàn tiền đã được tạo và gửi tới đơn vị tổ chức tour. Theo dõi tiến trình chuyển khoản thực tế tại mục Chi tiết hoàn tiền.";
    case "AwaitingOperatorReconsideration":
      return "Hệ thống sẽ thông báo ngay khi đơn vị tổ chức tour phản hồi đề xuất cuối cùng (Vòng 2) trong vòng 72 giờ.";
    case "AwaitingStaffReview":
      return "Nhân viên TripMate sẽ xem xét toàn bộ lịch sử thương lượng và căn cứ hợp đồng trước khi đưa ra quyết định.";
    case "AwaitingStaffEvidence":
      return "Vui lòng xem yêu cầu bổ sung bằng chứng bên dưới và gửi trước hạn để nhân viên tiếp tục giải quyết.";
    default:
      return "Đề xuất hiện ở chế độ chỉ đọc. Bạn có thể quay lại danh sách khiếu nại để theo dõi các yêu cầu khác.";
  }
}

function errorText(status: number, errorCode: unknown): string {
  if (status === 403 || errorCode === CODES.forbidden) return MSG.MSG126;
  if (status === 404 || errorCode === CODES.notFound) return MSG.notFound;
  if (errorCode === CODES.reasonRequired) return "Vui lòng nhập lý do hợp lệ (tối đa 1.000 ký tự).";
  if (errorCode === CODES.counterAmountInvalid) {
    return "Số tiền đề xuất phải lớn hơn 0 và không vượt quá mức hoàn tối đa.";
  }
  return MSG.MSG127;
}

async function readErrorCode(response: Response): Promise<unknown> {
  const body: unknown = await response.json().catch(() => null);
  return body && typeof body === "object" && "errorCode" in body ? body.errorCode : null;
}

async function fetchProposal(complaintId: string): Promise<FetchResult> {
  try {
    const response = await fetch(
      `/api/v1/traveler/complaints/${encodeURIComponent(complaintId)}/partial-refund-proposal`,
      { cache: "no-store" },
    );
    if (response.status === 401) return { kind: "unauthenticated" };
    if (!response.ok) {
      return { kind: "error", text: errorText(response.status, await readErrorCode(response)) };
    }
    const payload: unknown = await response.json().catch(() => null);
    if (!payload || typeof payload !== "object") return { kind: "error", text: MSG.MSG127 };
    return { kind: "ok", proposal: payload as PartialRefundProposal };
  } catch {
    return { kind: "error", text: MSG.MSG127 };
  }
}

/** UC-75 screen #97: the Traveler responds to a partial refund proposal (SRS §3.8.6.3). */
export function PartialRefundProposalPage({ complaintId }: { complaintId: string }) {
  // Another complaint id starts from a clean state: no answer, notice or proposal carries over.
  return <ProposalScreen key={complaintId} complaintId={complaintId} />;
}

function ProposalScreen({ complaintId }: { complaintId: string }) {
  const { status: sessionStatus } = useWebSession();
  const router = useRouter();
  const [proposal, setProposal] = useState<PartialRefundProposal | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [pendingDecision, setPendingDecision] = useState<Decision | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [responded, setResponded] = useState(false);
  const [submittedCounter, setSubmittedCounter] = useState<SubmittedCounterOffer | null>(null);

  const signInUrl = `${ROUTES.signIn}?returnUrl=${encodeURIComponent(
    ROUTES.account.partialRefundProposal(complaintId),
  )}`;

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    const result = await fetchProposal(complaintId);
    if (result.kind === "unauthenticated") {
      router.replace(signInUrl);
      return;
    }
    if (result.kind === "error") setLoadError(result.text);
    else setProposal(result.proposal);
    setLoading(false);
  }, [complaintId, router, signInUrl]);

  useEffect(() => {
    if (sessionStatus !== "authenticated") return;
    const timeoutId = window.setTimeout(() => {
      void load();
    }, 0);
    return () => window.clearTimeout(timeoutId);
  }, [load, sessionStatus]);

  useEffect(() => {
    if (sessionStatus === "unauthenticated") router.replace(signInUrl);
  }, [router, sessionStatus, signInUrl]);

  async function submit(decision: Decision, reason?: string, requestedAmount?: number) {
    setSubmitting(true);
    setNotice(null);
    try {
      const response = await fetch(
        `/api/v1/traveler/complaints/${encodeURIComponent(complaintId)}/partial-refund-proposal/response`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ decision, reason, requestedAmount }),
        },
      );
      if (response.status === 401) {
        router.replace(signInUrl);
        return;
      }
      if (response.ok) {
        const outcome: unknown = await response.json().catch(() => null);
        const status =
          outcome && typeof outcome === "object" && "status" in outcome && typeof outcome.status === "string"
            ? outcome.status
            : decision === "Accept"
              ? "Approved"
              : decision === "CounterOffer"
                ? "AwaitingOperatorReconsideration"
                : "AwaitingStaffReview";
        setProposal((current) =>
          current
            ? {
                ...current,
                status,
                canRespond: false,
                canCounterOffer: false,
                canDeclineFinally: false,
              }
            : current,
        );
        if (decision === "CounterOffer" && requestedAmount && reason) {
          setSubmittedCounter({ amount: requestedAmount, reason });
        }
        setResponded(true);
        setNotice({ tone: "success", text: MSG.MSG164 });
        return;
      }
      const errorCode = await readErrorCode(response);
      if (response.status === 409 || errorCode === CODES.responseClosed) {
        // G1/G5: answered already or past the deadline. Nothing changed; reload current state.
        setProposal((current) => (current ? { ...current, canRespond: false } : current));
        const reloaded = await fetchProposal(complaintId);
        if (reloaded.kind === "ok") setProposal(reloaded.proposal);
        return;
      }
      setNotice({ tone: "error", text: errorText(response.status, errorCode) });
    } catch {
      setNotice({ tone: "error", text: MSG.MSG127 });
    } finally {
      setSubmitting(false);
      setPendingDecision(null);
    }
  }

  return (
    <main className="mx-auto max-w-5xl px-4 py-6 sm:px-6 sm:py-8" lang="vi">
      <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
        <Link
          href={ROUTES.account.complaints}
          className="font-semibold text-[#174B4A] transition hover:text-[#103B39]"
        >
          ← Quay lại danh sách khiếu nại
        </Link>
        <span className="text-xs font-medium text-[#5B6E69]">
          Đề xuất hoàn tiền một phần · #{complaintId}
        </span>
      </div>

      {loading || sessionStatus !== "authenticated" ? (
        <section className="mt-4 rounded-2xl border border-[#DCE2DD] bg-white p-8 shadow-sm">
          <p className="py-10 text-center text-sm text-[#5B6E69]">Đang tải đề xuất hoàn tiền…</p>
        </section>
      ) : loadError ? (
        <section className="mt-4 space-y-4 rounded-2xl border border-[#DCE2DD] bg-white p-6 shadow-sm">
          <h1 className="text-xl font-bold text-[#1C2928]">Đề xuất hoàn tiền một phần</h1>
          <FeedbackAlert tone="error">{loadError}</FeedbackAlert>
          {loadError === MSG.MSG127 ? (
            <ActionButton type="button" onClick={() => void load()}>
              Thử lại
            </ActionButton>
          ) : null}
        </section>
      ) : proposal ? (
        <ProposalDetails
          proposal={proposal}
          notice={notice}
          responded={responded}
          submitting={submitting}
          submittedCounter={submittedCounter}
          onChoose={setPendingDecision}
          onCounterOffer={(reason, amount) => void submit("CounterOffer", reason, amount)}
          onFinalDecline={(reason) => void submit("Decline", reason)}
        />
      ) : null}

      {proposal && ["AwaitingStaffReview", "AwaitingStaffEvidence", "Approved", "Rejected"].includes(proposal.status) ? (
        <PartyStaffReviewPanel key={proposal.complaintId} complaintId={proposal.complaintId} party="Traveler" />
      ) : null}

      {pendingDecision && proposal ? (
        <ConfirmDecisionDialog
          decision={pendingDecision}
          bookingCode={proposal.bookingCode}
          amount={proposal.proposedAmount}
          submitting={submitting}
          onConfirm={() => void submit(pendingDecision)}
          onCancel={() => setPendingDecision(null)}
        />
      ) : null}
    </main>
  );
}

function NegotiationStepper({ proposal, stepIndex }: { proposal: PartialRefundProposal; stepIndex: number }) {
  const finalLabel =
    proposal.status === "Approved"
      ? "Hoàn tiền"
      : proposal.status === "AwaitingStaffReview" || proposal.status === "AwaitingStaffEvidence"
        ? "Nhân viên"
        : "Kết thúc";

  const steps = [
    { title: "Vòng 1", subtitle: "Đề xuất đầu" },
    { title: "Xem xét lại", subtitle: "Phản đề xuất" },
    { title: "Vòng 2", subtitle: "Đề xuất cuối" },
    { title: finalLabel, subtitle: "Kết quả" },
  ];

  return (
    <ol className="grid grid-cols-4 gap-2 pt-2 sm:gap-3" aria-label="Tiến trình thương lượng 2 vòng">
      {steps.map((step, index) => {
        const done = index < stepIndex;
        const active = index === stepIndex;
        const barClass = done
          ? "bg-[#174B4A]/55"
          : active
            ? "bg-[#174B4A]"
            : "bg-[#DCE2DD]";
        const titleClass = active
          ? "text-[#174B4A]"
          : done
            ? "text-[#1C2928]"
            : "text-[#5B6E69]";
        return (
          <li key={step.title} className="min-w-0 space-y-1">
            <div className={`h-1.5 rounded-full ${barClass}`} aria-hidden="true" />
            <p className={`truncate text-xs font-bold ${titleClass}`}>{step.title}</p>
            <p className="hidden truncate text-[11px] text-[#5B6E69] sm:block">{step.subtitle}</p>
          </li>
        );
      })}
    </ol>
  );
}

function ProposalDetails({
  proposal,
  notice,
  responded,
  submitting,
  submittedCounter,
  onChoose,
  onCounterOffer,
  onFinalDecline,
}: {
  proposal: PartialRefundProposal;
  notice: Notice | null;
  responded: boolean;
  submitting: boolean;
  submittedCounter: SubmittedCounterOffer | null;
  onChoose: (decision: Decision) => void;
  onCounterOffer: (reason: string, amount: number) => void;
  onFinalDecline: (reason: string) => void;
}) {
  const copy = statusCopy(proposal);
  const maxCap = proposal.refundableAmount ?? 0;
  const pct = maxCap > 0 ? Math.min(100, Math.round((proposal.proposedAmount / maxCap) * 100)) : null;

  return (
    <div className="mt-4 space-y-5 text-sm">
      <h1 className="sr-only">Đề xuất hoàn tiền một phần</h1>

      {notice ? <FeedbackAlert tone={notice.tone}>{notice.text}</FeedbackAlert> : null}
      {copy.showClosedAlert && !responded ? (
        <FeedbackAlert tone="warning">{MSG.MSG165}</FeedbackAlert>
      ) : null}

      {/* Status Header & 2-Round Stepper */}
      <section className={`space-y-3 rounded-2xl border p-4 sm:p-5 ${copy.bannerClass}`}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[11px] font-bold uppercase tracking-wider text-[#5B6E69]">Mã đặt tour</p>
            <p className="mt-0.5 break-words font-mono text-xl font-extrabold text-[#1C2928] sm:text-2xl">
              {proposal.bookingCode}
            </p>
          </div>
          <span
            className={`shrink-0 rounded-full px-3 py-1 text-xs font-bold ${copy.badgeClass}`}
          >
            {copy.label}
          </span>
        </div>
        <p className="text-sm leading-relaxed text-[#1C2928]">{copy.description}</p>
        <NegotiationStepper proposal={proposal} stepIndex={copy.stepIndex} />
      </section>

      {/* 2-Column Desktop / 1-Column Mobile */}
      <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-12">
        <div className="min-w-0 space-y-4 lg:col-span-7">
          {/* Amount Breakdown Card */}
          <section className="space-y-4 rounded-2xl border border-[#DCE2DD] bg-white p-5 shadow-sm">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <p className="text-xs font-semibold text-[#5B6E69]">
                  Số tiền đơn vị tổ chức tour đề xuất hoàn
                </p>
                <p className="mt-1 text-2xl font-extrabold tabular-nums text-[#174B4A] sm:text-3xl">
                  {formatVnd(proposal.proposedAmount)}
                </p>
              </div>
              {pct !== null ? (
                <span className="rounded-full bg-[#E8F0EA] px-3 py-1 text-xs font-bold tabular-nums text-[#174B4A]">
                  {pct}% mức hoàn tối đa
                </span>
              ) : null}
            </div>

            {pct !== null ? (
              <div className="space-y-1.5">
                <div className="h-2 w-full overflow-hidden rounded-full bg-[#E8F0EA]">
                  <div
                    className="h-full rounded-full bg-[#174B4A] transition-all"
                    style={{ width: `${pct}%` }}
                  />
                </div>
                <div className="flex items-center justify-between text-xs tabular-nums text-[#5B6E69]">
                  <span>0 ₫</span>
                  <span>
                    Mức hoàn tối đa:{" "}
                    <strong className="text-[#1C2928]">{formatVnd(maxCap)}</strong>
                  </span>
                </div>
              </div>
            ) : null}

            <dl className="grid grid-cols-1 gap-3 border-t border-[#DCE2DD] pt-4 text-xs sm:grid-cols-2">
              <div className="flex items-center justify-between sm:block">
                <dt className="text-[#5B6E69]">Hạn phản hồi</dt>
                <dd className="font-bold tabular-nums text-[#1C2928] sm:mt-0.5">
                  {formatDeadline(proposal.responseDeadlineUtc)}
                </dd>
              </div>
              <div className="flex items-center justify-between sm:block">
                <dt className="text-[#5B6E69]">Lượt thương lượng</dt>
                <dd className="font-bold text-[#1C2928] sm:mt-0.5">
                  {roundDetailLabel(proposal)}
                </dd>
              </div>
            </dl>

            {proposal.proposalReason ? (
              <div className="rounded-xl border border-[#DCE2DD] bg-[#F7F5EF] p-3.5 text-xs leading-relaxed">
                <p className="font-bold text-[#5B6E69]">Lý do đề xuất từ đơn vị tổ chức tour</p>
                <p className="mt-1 whitespace-pre-wrap text-[#1C2928]">{proposal.proposalReason}</p>
              </div>
            ) : null}
          </section>

          {submittedCounter ? (
            <section className="space-y-1.5 rounded-2xl border border-[#DCE2DD] bg-white p-4 text-xs shadow-sm">
              <h2 className="font-bold text-[#174B4A]">Phản đề xuất bạn đã gửi (Vòng 1)</h2>
              <p className="text-[#1C2928]">
                Số tiền mong muốn:{" "}
                <strong className="tabular-nums">{formatVnd(submittedCounter.amount)}</strong>
              </p>
              <p className="whitespace-pre-wrap text-[#5B6E69]">
                Lý do: {submittedCounter.reason}
              </p>
            </section>
          ) : null}
        </div>

        {/* Right Decision / Next Step Column */}
        <aside className="min-w-0 lg:col-span-5">
          {proposal.canRespond ? (
            <section className="space-y-4 rounded-2xl border border-[#DCE2DD] bg-white p-5 shadow-sm">
              <div>
                <h2 className="text-base font-bold text-[#1C2928]">Quyết định của bạn</h2>
                <p className="mt-0.5 text-xs text-[#5B6E69]">
                  Chấp nhận mức hoàn hiện tại hoặc gửi phản hồi trước hạn.
                </p>
              </div>

              <ActionButton
                type="button"
                className="min-h-12 w-full"
                disabled={submitting}
                onClick={() => onChoose("Accept")}
              >
                Chấp nhận mức hoàn {formatVnd(proposal.proposedAmount)}
              </ActionButton>

              {proposal.canCounterOffer || proposal.canDeclineFinally ? (
                <div className="flex items-center gap-3 text-xs text-[#5B6E69]">
                  <span className="h-px flex-1 bg-[#DCE2DD]" aria-hidden="true" />
                  <span>hoặc</span>
                  <span className="h-px flex-1 bg-[#DCE2DD]" aria-hidden="true" />
                </div>
              ) : null}

              {proposal.canCounterOffer ? (
                <CounterOfferForm
                  maxAmount={maxCap > 0 ? maxCap : proposal.proposedAmount}
                  submitting={submitting}
                  onSubmit={onCounterOffer}
                />
              ) : null}

              {proposal.canDeclineFinally ? (
                <FinalDeclineForm submitting={submitting} onSubmit={onFinalDecline} />
              ) : null}
            </section>
          ) : (
            <section className="space-y-3 rounded-2xl border border-[#DCE2DD] bg-white p-5 shadow-sm">
              <h2 className="text-base font-bold text-[#1C2928]">Bước tiếp theo</h2>
              <p className="text-xs leading-relaxed text-[#5B6E69]">
                {nextStepDescription(proposal)}
              </p>
              {proposal.status === "Approved" ? (
                <Link
                  href={`/bookings/${encodeURIComponent(proposal.bookingId)}/refund`}
                  className="inline-flex min-h-11 w-full items-center justify-center rounded-xl bg-[#174B4A] px-4 py-2.5 text-xs font-bold text-white transition hover:bg-[#103B39]"
                >
                  Theo dõi tiến trình hoàn tiền
                </Link>
              ) : (
                <Link
                  href={ROUTES.account.complaints}
                  className="inline-flex min-h-11 w-full items-center justify-center rounded-xl border border-[#DCE2DD] bg-white px-4 py-2.5 text-xs font-bold text-[#174B4A] transition hover:bg-[#F7F5EF]"
                >
                  Về danh sách khiếu nại
                </Link>
              )}
            </section>
          )}
        </aside>
      </div>
    </div>
  );
}

function CounterOfferForm({
  maxAmount,
  submitting,
  onSubmit,
}: {
  maxAmount: number;
  submitting: boolean;
  onSubmit: (reason: string, amount: number) => void;
}) {
  const [reason, setReason] = useState("");
  const [amount, setAmount] = useState("");
  const numericAmount = Number(amount);
  const valid =
    reason.trim().length > 0 &&
    Number.isFinite(numericAmount) &&
    numericAmount > 0 &&
    numericAmount <= maxAmount;
  const presets = [50, 75, 100].map((percent) => ({
    percent,
    value: Math.round((maxAmount * percent) / 100),
  }));

  return (
    <div className="space-y-3 rounded-xl border border-amber-200 bg-[#FFFBF2] p-4">
      <div>
        <h3 className="text-xs font-bold text-[#1C2928]">Chưa hài lòng với mức đề xuất?</h3>
        <p className="mt-0.5 text-xs text-[#5B6E69]">
          Bạn có 1 lần gửi đề xuất mức khác (tối đa {formatVnd(maxAmount)}). Đơn vị tổ chức tour có 1 lần
          cuối điều chỉnh.
        </p>
      </div>

      {maxAmount > 0 ? (
        <div className="grid grid-cols-3 gap-1.5" role="group" aria-label="Chọn nhanh tỷ lệ hoàn tiền">
          {presets.map((preset) => {
            const active = Number.isFinite(numericAmount) && numericAmount === preset.value;
            return (
              <button
                key={preset.percent}
                type="button"
                disabled={submitting}
                onClick={() => setAmount(String(preset.value))}
                className={`flex flex-col items-center justify-center rounded-lg border px-2 py-1.5 text-center tabular-nums transition ${
                  active
                    ? "border-[#174B4A] bg-[#E8F0EA] text-[#174B4A]"
                    : "border-[#DCE2DD] bg-white text-[#174B4A] hover:bg-[#E8F0EA]"
                }`}
              >
                <span className="text-xs font-bold leading-tight">{preset.percent}%</span>
                <span className="mt-0.5 text-[11px] font-medium leading-tight text-[#5B6E69]">
                  {formatVnd(preset.value)}
                </span>
              </button>
            );
          })}
        </div>
      ) : null}

      <div>
        <label className="block text-xs font-bold text-[#1C2928]" htmlFor="counter-offer-amount">
          Số tiền mong muốn (VND)
        </label>
        <input
          id="counter-offer-amount"
          inputMode="numeric"
          placeholder="Ví dụ: 800000"
          value={amount}
          onChange={(event) => setAmount(event.target.value)}
          disabled={submitting}
          className="mt-1 w-full rounded-xl border border-[#DCE2DD] bg-white px-3 py-2 text-xs tabular-nums text-[#1C2928] focus:border-[#174B4A] focus:outline-none"
        />
      </div>

      <div>
        <label className="block text-xs font-bold text-[#1C2928]" htmlFor="counter-offer-reason">
          Lý do đề xuất mức này
        </label>
        <textarea
          id="counter-offer-reason"
          value={reason}
          onChange={(event) => setReason(event.target.value)}
          maxLength={1000}
          disabled={submitting}
          placeholder="Giải thích chi phí bị ảnh hưởng để đơn vị tổ chức tour xem xét..."
          className="mt-1 min-h-20 w-full rounded-xl border border-[#DCE2DD] bg-white p-3 text-xs text-[#1C2928] focus:border-[#174B4A] focus:outline-none"
        />
        <p className="mt-0.5 text-right text-[11px] tabular-nums text-[#5B6E69]">
          {reason.length}/1000
        </p>
      </div>

      <ActionButton
        type="button"
        variant="outline"
        className="w-full border-[#995436] text-[#995436] hover:bg-[#FEF3E2]"
        disabled={submitting || !valid}
        onClick={() => onSubmit(reason.trim(), numericAmount)}
      >
        Gửi đề xuất mức khác
      </ActionButton>
    </div>
  );
}

function FinalDeclineForm({
  submitting,
  onSubmit,
}: {
  submitting: boolean;
  onSubmit: (reason: string) => void;
}) {
  const [reason, setReason] = useState("");
  return (
    <div className="space-y-3 rounded-xl border border-rose-200 bg-[#FDECEF] p-4">
      <div>
        <h3 className="text-xs font-bold text-[#9F1239]">Không đồng ý đề xuất cuối cùng?</h3>
        <p className="mt-0.5 text-xs text-[#881337]">
          Từ chối ở Vòng 2 sẽ chuyển hồ sơ sang Nhân viên TripMate xem xét theo hợp đồng hợp tác.
        </p>
      </div>

      <div>
        <label className="block text-xs font-bold text-[#1C2928]" htmlFor="final-decline-reason">
          Lý do từ chối đề xuất cuối
        </label>
        <textarea
          id="final-decline-reason"
          value={reason}
          onChange={(event) => setReason(event.target.value)}
          maxLength={1000}
          disabled={submitting}
          placeholder="Nhập lý do bạn không đồng ý với mức đề xuất lần cuối..."
          className="mt-1 min-h-20 w-full rounded-xl border border-[#DCE2DD] bg-white p-3 text-xs text-[#1C2928] focus:border-[#174B4A] focus:outline-none"
        />
        <p className="mt-0.5 text-right text-[11px] tabular-nums text-[#5B6E69]">
          {reason.length}/1000
        </p>
      </div>

      <ActionButton
        type="button"
        variant="outline"
        className="w-full border-[#E02D4D] text-[#E02D4D] hover:bg-rose-50"
        disabled={submitting || !reason.trim()}
        onClick={() => onSubmit(reason.trim())}
      >
        Từ chối &amp; chuyển nhân viên xem xét
      </ActionButton>
    </div>
  );
}

function ConfirmDecisionDialog({
  decision,
  bookingCode,
  amount,
  submitting,
  onConfirm,
  onCancel,
}: {
  decision: Decision;
  bookingCode: string;
  amount: number;
  submitting: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const accept = decision === "Accept";
  const dialogRef = useRef<HTMLDivElement>(null);

  // Same keyboard behavior as LogoutDialog: focus moves in, Tab stays in, focus returns on close.
  useLayoutEffect(() => {
    const previouslyFocused = document.activeElement;
    dialogRef.current?.querySelector<HTMLElement>("button:not([disabled])")?.focus();
    return () => {
      if (previouslyFocused instanceof HTMLElement) previouslyFocused.focus();
    };
  }, []);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !submitting) onCancel();
      if (event.key !== "Tab") return;
      const controls = Array.from(
        dialogRef.current?.querySelectorAll<HTMLElement>("button:not([disabled])") ?? [],
      );
      if (controls.length === 0) return;
      const first = controls[0];
      const last = controls[controls.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = previousOverflow;
    };
  }, [onCancel, submitting]);

  return (
    <div
      ref={dialogRef}
      role="dialog"
      aria-modal="true"
      aria-labelledby="partial-refund-confirm-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0C2423]/50 p-4"
    >
      <div className="w-full max-w-md rounded-2xl border border-[#DCE2DD] bg-white p-6 shadow-xl" lang="vi">
        <h2 id="partial-refund-confirm-title" className="text-lg font-bold text-[#1C2928]">
          {accept ? "Chấp nhận hoàn tiền một phần?" : "Từ chối đề xuất hoàn tiền?"}
        </h2>
        <p className="mt-2 text-sm leading-relaxed text-[#5B6E69]">
          {accept
            ? `Bạn đồng ý nhận khoản hoàn tiền ${formatVnd(amount)} cho đơn ${bookingCode}. Khoản tiền sẽ được chi trả sau khi đơn vị tổ chức tour xác nhận.`
            : "Đề xuất sẽ kết thúc và nhân viên TripMate sẽ xem xét khiếu nại theo hợp đồng hợp tác."}{" "}
          Bạn không thể thay đổi lựa chọn sau khi xác nhận.
        </p>
        <div className="mt-5 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
          <ActionButton type="button" variant="outline" disabled={submitting} onClick={onCancel}>
            Quay lại
          </ActionButton>
          <ActionButton type="button" loading={submitting} onClick={onConfirm}>
            {accept ? "Xác nhận chấp nhận" : "Xác nhận từ chối"}
          </ActionButton>
        </div>
      </div>
    </div>
  );
}
