export type OperatorComplaintAction = 'AcceptFullRefund' | 'ProposePartialRefund' | 'Reject';

export interface OperatorComplaintListItem {
  complaintId: number;
  bookingId: number;
  bookingCode: string;
  tourTitle: string;
  status: string;
  reasonCategory: string;
  submittedAtUtc: string;
  responseDeadlineUtc: string;
  refundableAmount: number;
  evidenceCount: number;
}

export interface OperatorComplaintPage {
  items: OperatorComplaintListItem[];
  page: number;
  pageSize: number;
  totalCount: number;
}

export interface OperatorComplaintEvidence {
  evidenceId: number;
  fileName: string;
  contentType: string;
  sizeBytes: number;
  temporaryDownloadUrl: string | null;
}

export interface OperatorComplaintDetail extends OperatorComplaintListItem {
  reasonDetail: string;
  travelerResponseDeadlineUtc: string | null;
  responseAction: OperatorComplaintAction | null;
  proposedRefundAmount: number | null;
  partialRefundProposalReason: string | null;
  partialRefundProposalRound: number;
  operatorReconsiderationDeadlineUtc: string | null;
  counterOfferAmount: number | null;
  counterOfferReason: string | null;
  rejectionReason: string | null;
  refundId: number | null;
  availableActions: OperatorComplaintAction[];
  evidence: OperatorComplaintEvidence[];
}

export interface ComplaintResponseResult {
  complaintId: number;
  status: string;
  responseAction: OperatorComplaintAction | null;
  refundableAmount: number;
  proposedRefundAmount: number | null;
  partialRefundProposalReason?: string | null;
  travelerResponseDeadlineUtc: string | null;
  refundId: number | null;
  isReplay: boolean;
}

export function formatVnd(value: number): string {
  return `${new Intl.NumberFormat('vi-VN').format(value)} ₫`;
}

export function formatDateTime(value: string | null): string {
  if (!value) return '—';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '—' : new Intl.DateTimeFormat('vi-VN', {
    dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Ho_Chi_Minh',
  }).format(date);
}

/** Nhãn hiển thị cho đơn vị tổ chức tour; giá trị trạng thái trên API giữ nguyên tiếng Anh. */
const STATUS_LABELS: Readonly<Record<string, string>> = {
  AwaitingOperatorResponse: 'Chờ bạn phản hồi',
  AwaitingTravelerResponse: 'Chờ du khách phản hồi',
  AwaitingOperatorReconsideration: 'Chờ bạn xem xét lại',
  AwaitingStaffReview: 'Chờ nhân viên xem xét',
  AwaitingStaffEvidence: 'Chờ bổ sung bằng chứng',
  Approved: 'Đã duyệt hoàn tiền',
  Declined: 'Đã từ chối',
  Resolved: 'Đã giải quyết',
  Rejected: 'Bị từ chối',
  Expired: 'Đã hết hạn',
};

export function complaintStatusLabel(status: string): string {
  return STATUS_LABELS[status] ?? status;
}

export function complaintStatusClass(status: string): string {
  switch (status) {
    case 'Approved':
    case 'Resolved':
      return 'border-[#CBE0D4] bg-[#E8F0EA] text-[#103B39]';
    case 'Declined':
    case 'Rejected':
      return 'border-rose-200 bg-rose-50 text-rose-800';
    case 'Expired':
      return 'border-slate-200 bg-slate-100 text-slate-700';
    default:
      return 'border-[#F2D8B3] bg-[#FBF3E8] text-[#8F5419]';
  }
}

/** Parse Vietnamese integer VND input (e.g. "500000", "500.000", "500 000") strictly without misreading dots as decimals. */
export function parseVndInput(raw: string): number {
  const cleaned = raw.trim().replace(/\s+/g, '');
  if (/^\d+$/.test(cleaned)) return Number(cleaned);
  if (/^\d{1,3}(?:\.\d{3})+$/.test(cleaned)) return Number(cleaned.replaceAll('.', ''));
  return Number.NaN;
}
