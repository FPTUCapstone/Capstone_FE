// Chuỗi tạm (UC-41): chờ Lead/PO gán MSG chính thức, đồng bộ với mã BE tạm.
export const cancellationMessages = {
  title: 'Hủy đơn đặt tour',
  refundLabel: 'Số tiền hoàn dự kiến',
  refundPending: 'Đang chờ xử lý hoàn tiền',
  noRefund: 'Không hoàn tiền',
  reasonLabel: 'Lý do (tùy chọn)',
  confirmLabel: 'Tôi xác nhận hủy đơn đặt tour và chấp nhận mức hoàn trên',
  confirm: 'Xác nhận hủy',
  close: 'Đóng',
  loading: 'Đang tải thông tin hủy…',
  cancelled: 'Đơn đặt tour đã được hủy.',
  refundReconciliation: 'Đơn đặt tour đã được hủy. Khoản hoàn cần được TripMate đối soát thanh toán trước khi tiếp tục.',
  refundNotRequired: 'Đơn đặt tour đã được hủy. Không tìm thấy thanh toán đã xác minh nên không tạo yêu cầu hoàn tiền.',
  failed: 'Không thể hủy đơn đặt tour lúc này. Vui lòng thử lại.',
} as const;
