import type { RefundStatus } from '../types/refundLifecycle';

/** What each status means for the Tour Operator; the first two are the ones it must act on. */
export const OPERATOR_REFUND_STATUS_LABELS: Record<RefundStatus, string> = {
  PendingOperatorConfirmation: 'Chờ bạn xác nhận',
  AwaitingPartnerReturn: 'Chờ bạn chuyển hoàn',
  ReturnReported: 'Đã báo chuyển hoàn',
  ReturnReceived: 'Đã nhận khoản chuyển hoàn',
  Reconciliation: 'Đang đối chiếu',
  Escalated: 'Đã chuyển cấp xử lý',
  Pending: 'Chờ hoàn tiền',
  Processing: 'Đang hoàn tiền',
  RetryPending: 'Đang chờ thử lại',
  ManualReview: 'Đang xem xét thủ công',
  Processed: 'Đã hoàn tiền',
  Failed: 'Không thành công',
  Rejected: 'Bị từ chối',
};

export const formatOperatorDateTime = (value: string): string =>
  new Intl.DateTimeFormat('vi-VN', {
    timeZone: 'Asia/Ho_Chi_Minh',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(value));

export const formatOperatorDate = (value: string): string =>
  new Intl.DateTimeFormat('vi-VN', { timeZone: 'UTC', day: '2-digit', month: '2-digit', year: 'numeric' }).format(
    new Date(`${value}T00:00:00Z`),
  );
