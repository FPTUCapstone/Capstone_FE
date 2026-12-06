"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";

import { PublicNavigation } from "@/components/navigation/PublicNavigation";
import { useWebSession } from "@/features/auth/session/useWebSession";
import { ROUTES } from "@/lib/routes";
import { ActionButton } from "@/components/ui/ActionButton";
import { openSupportChat } from "@/features/traveler/support-chat/supportChatEvents";

type RefundProgress = {
  bookingId: number;
  bookingCode: string;
  refundAmount: number;
  status:
    | "Pending"
    | "Processing"
    | "RetryPending"
    | "ManualReview"
    | "Processed"
    | "Failed"
    | "Rejected"
    | "PendingOperatorConfirmation"
    | "AwaitingPartnerReturn"
    | "ReturnReported"
    | "ReturnReceived"
    | "Reconciliation"
    | "Escalated";
  gatewayReference?: string | null;
  attemptCount: number;
  requestedAtUtc: string;
  processedAtUtc?: string | null;
  nextAttemptAtUtc?: string | null;
  lastErrorCode?: string | null;
};

function formatVnd(amount: number) {
  return new Intl.NumberFormat("vi-VN", {
    style: "currency",
    currency: "VND",
    maximumFractionDigits: 0,
  }).format(amount);
}

function formatDate(iso?: string | null) {
  if (!iso) return "—";
  const date = new Date(iso);
  return Number.isNaN(date.getTime())
    ? "—"
    : new Intl.DateTimeFormat("vi-VN", {
        dateStyle: "medium",
        timeStyle: "short",
        timeZone: "Asia/Ho_Chi_Minh",
      }).format(date);
}

function statusCopy(status: RefundProgress["status"]) {
  switch (status) {
    case "Processed":
      return {
        label: "Đã hoàn tiền",
        tone: "bg-emerald-100 text-emerald-800",
        description:
          "Tiền đã được hoàn qua kênh thanh toán ban đầu.",
      };
    case "ManualReview":
      return {
        label: "Đang kiểm tra thủ công",
        tone: "bg-amber-100 text-amber-800",
        description:
          "TripMate đang đối chiếu khoản hoàn tiền này với đơn vị thanh toán.",
      };
    case "Failed":
      return {
        label: "Cần xử lý",
        tone: "bg-rose-100 text-rose-800",
        description:
          "Không thể hoàn tiền tự động. Bộ phận hỗ trợ sẽ liên hệ xử lý.",
      };
    case "Rejected":
      return {
        label: "Yêu cầu hoàn tiền không được duyệt",
        tone: "bg-slate-200 text-slate-700",
        description:
          "Yêu cầu hoàn tiền này không được duyệt theo chính sách áp dụng.",
      };
    case "RetryPending":
      return {
        label: "Đã lên lịch thử lại",
        tone: "bg-sky-100 text-sky-800",
        description: "Hệ thống sẽ sớm thử hoàn tiền lại.",
      };
    case "Processing":
      return {
        label: "Đang xử lý hoàn tiền",
        tone: "bg-blue-100 text-blue-800",
        description: "Đơn vị thanh toán đang xử lý khoản hoàn tiền của bạn.",
      };
    // UC-42 pre-settlement bookkeeping (SRS alignment spec, Screen 4): collapsed into one
    // "Đã yêu cầu hoàn tiền" label — the operator-share mechanics are TripMate/operator-internal
    // state the traveler was never shown a breakdown of (SRS 3.10.2 Figure 99's own four-step
    // timeline begins only once UC-67 actually starts).
    case "PendingOperatorConfirmation":
    case "AwaitingPartnerReturn":
    case "ReturnReported":
      return {
        label: "Đã yêu cầu hoàn tiền",
        tone: "bg-blue-100 text-blue-800",
        description:
          "Yêu cầu hoàn tiền đã được tiếp nhận và đang chờ đơn vị tổ chức tour xác nhận.",
      };
    case "ReturnReceived":
      return {
        label: "Đang xử lý hoàn tiền",
        tone: "bg-blue-100 text-blue-800",
        description: "Tiền hoàn đang được chuyển.",
      };
    case "Reconciliation":
      return {
        label: "Đang xem xét",
        tone: "bg-amber-100 text-amber-800",
        description: "TripMate đang kiểm tra thông tin thanh toán của khoản hoàn tiền này.",
      };
    case "Escalated":
      return {
        label: "Cần xử lý",
        tone: "bg-rose-100 text-rose-800",
        description:
          "Không thể hoàn tiền tự động. Bộ phận hỗ trợ sẽ liên hệ xử lý.",
      };
    default:
      return {
        label: "Đã yêu cầu hoàn tiền",
        tone: "bg-blue-100 text-blue-800",
        description: "Yêu cầu hoàn tiền của bạn đã được tiếp nhận.",
      };
  }
}

export function RefundProgressPage({ bookingId, embedded = false }: { bookingId: string; embedded?: boolean }) {
  const { status: sessionStatus } = useWebSession();
  const router = useRouter();
  const [progress, setProgress] = useState<RefundProgress | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await fetch(
        `/api/v1/bookings/${encodeURIComponent(bookingId)}/refund`,
        { cache: "no-store" },
      );
      const payload: unknown = await response.json().catch(() => null);
      if (response.status === 401) {
        router.replace(
          `${ROUTES.signIn}?returnUrl=${encodeURIComponent(`/bookings/${bookingId}/refund`)}`,
        );
        return;
      }
      if (!response.ok || !payload || typeof payload !== "object") {
        setError(
          response.status === 404
            ? "Đơn đặt tour này không có hồ sơ hoàn tiền."
            : "Không thể tải tiến trình hoàn tiền. Vui lòng thử lại.",
        );
        return;
      }
      setProgress(payload as RefundProgress);
    } catch {
      setError(
        "Không thể tải tiến trình hoàn tiền. Vui lòng kiểm tra kết nối và thử lại.",
      );
    } finally {
      setLoading(false);
    }
  }, [bookingId, router]);

  useEffect(() => {
    if (sessionStatus !== "authenticated") return;
    const timeoutId = window.setTimeout(() => {
      void load();
    }, 0);
    return () => window.clearTimeout(timeoutId);
  }, [load, sessionStatus]);

  useEffect(() => {
    if (sessionStatus === "unauthenticated") {
      router.replace(
        `${ROUTES.signIn}?returnUrl=${encodeURIComponent(`/bookings/${bookingId}/refund`)}`,
      );
    }
  }, [bookingId, router, sessionStatus]);

  const content =
    loading || sessionStatus === "restoring" ? (
      <p className="py-14 text-center text-sm text-slate-600">
        Đang tải tiến trình hoàn tiền…
      </p>
    ) : error ? (
      <div className="py-10 text-center">
        <p className="text-sm text-rose-700">{error}</p>
        <button
          type="button"
          onClick={() => void load()}
          className="mt-4 rounded-xl bg-[#174B4A] px-4 py-2 text-sm font-bold text-white"
        >
          Thử lại
        </button>
      </div>
    ) : progress ? (
      <RefundDetails progress={progress} />
    ) : null;

  const Container = embedded ? 'div' : 'main';
  const Heading = embedded ? 'h2' : 'h1';
  return (
    <div className={embedded ? '' : 'min-h-screen bg-[#f8fafc]'}>
      {!embedded && <PublicNavigation />}
      <Container className={embedded ? '' : 'mx-auto max-w-xl px-4 py-8'}>
        {!embedded && <Link
          href={ROUTES.home}
          className="text-sm font-semibold text-[#174B4A]"
        >
          ← Quay lại TripMate
        </Link>}
        <section className={embedded ? 'space-y-4 rounded-xl bg-slate-50/50 p-4' : 'mt-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm'}>
          <Heading className="text-xl font-bold text-[#1C2928]">Tiến trình hoàn tiền</Heading>
          <p className="mt-1 text-sm text-slate-600">
            Theo dõi hoàn tiền cho đơn đặt tour {bookingId}.
          </p>
          {content}
          {!loading && !error && progress && sessionStatus === 'authenticated' ? (
            <ActionButton type="button" variant="outline" className="mt-4"
              onClick={() => openSupportChat({ kind: 'refund', id: bookingId })}>
              Hỏi về khoản hoàn tiền này
            </ActionButton>
          ) : null}
        </section>
      </Container>
    </div>
  );
}

function RefundDetails({ progress }: { progress: RefundProgress }) {
  const copy = statusCopy(progress.status);
  return (
    <div className="mt-6 space-y-4 text-sm">
      <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Đơn đặt tour
            </p>
            <p className="mt-1 font-mono font-bold text-[#1C2928]">
              {progress.bookingCode}
            </p>
          </div>
          <span
            className={`rounded-full px-3 py-1 text-xs font-bold ${copy.tone}`}
          >
            {copy.label}
          </span>
        </div>
        <p className="mt-3 text-slate-600">{copy.description}</p>
      </div>
      <dl className="divide-y divide-slate-100 rounded-xl border border-slate-200">
        <Detail
          label="Số tiền hoàn"
          value={formatVnd(progress.refundAmount)}
        />
        <Detail label="Ngày yêu cầu" value={formatDate(progress.requestedAtUtc)} />
        <Detail label="Ngày hoàn tất" value={formatDate(progress.processedAtUtc)} />
        {progress.nextAttemptAtUtc && (
          <Detail
            label="Lần thử tiếp theo"
            value={formatDate(progress.nextAttemptAtUtc)}
          />
        )}
        {progress.gatewayReference && (
          <Detail label="Mã tham chiếu" value={progress.gatewayReference} mono />
        )}
        {progress.attemptCount > 0 && (
          <Detail label="Số lần thử" value={String(progress.attemptCount)} />
        )}
      </dl>
      {(progress.status === "Failed" || progress.status === "Escalated") && (
        <p className="rounded-xl bg-amber-50 p-3 text-xs text-amber-900">
          Bạn không cần làm gì thêm. Bộ phận hỗ trợ sẽ liên hệ nếu cần thêm thông tin.
        </p>
      )}
    </div>
  );
}

function Detail({
  label,
  value,
  mono = false,
}: {
  label: string;
  value: string;
  mono?: boolean;
}) {
  return (
    <div className="flex items-start justify-between gap-4 px-4 py-3">
      <dt className="text-slate-500">{label}</dt>
      <dd
        className={`text-right font-semibold text-slate-800 ${mono ? "font-mono text-xs" : ""}`}
      >
        {value}
      </dd>
    </div>
  );
}
