/**
 * UC-75 Respond to Partial Refund Proposal (SRS §3.8.6.3, screen #97).
 *
 * Vietnamese catalogue messages synchronized with Capstone_Mobile (partial_refund_proposal_en.dart).
 * MSG164 is borrowed from §3.8.6.2 for the success feedback (team decision G2).
 */
export const partialRefundMessages = {
  MSG126: "Bạn không có quyền truy cập chức năng này.",
  MSG127:
    "TripMate tạm thời không thể xử lý yêu cầu của bạn. Vui lòng kiểm tra kết nối và thử lại.",
  MSG164: "Phản hồi của bạn đã được ghi nhận.",
  MSG165: "Thời hạn phản hồi đã kết thúc. Yêu cầu này không còn có thể trả lời.",
  notFound: "Không tìm thấy đề xuất hoàn tiền một phần này.",
} as const;

export const PARTIAL_REFUND_ERROR_CODES = {
  notFound: "complaint.not_found",
  forbidden: "complaint.partial_refund.forbidden",
  responseClosed: "complaint.partial_refund.response_closed",
  reasonRequired: "complaint.partial_refund.reason_required",
  counterAmountInvalid: "complaint.partial_refund.counter_amount_invalid",
  invalidDecision: "INVALID_DECISION",
  unauthenticated: "UNAUTHENTICATED",
  unavailable: "PARTIAL_REFUND_UNAVAILABLE",
} as const;
