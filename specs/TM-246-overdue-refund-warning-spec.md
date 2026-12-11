# TM-246: Cảnh báo quá hạn chuyển tiền hoàn trên dashboard Tour Operator (BR-216, BR-217), phần FE

Trạng thái: APPROVED bởi Mai Nguyễn Tiến Đạt, 11/12/2026. Spec BE: `Capstone_BE/specs/TM-246-overdue-refund-transfer-lock-spec.md`. Thay `TM-246-operator-debt-warning-spec.md`, vốn dựa trên BR-189 (đã nghỉ 29/11/2026).

## Phạm vi
- BFF `GET /api/v1/operator/direct-refunds/overdue-summary`, thay route `payout-settlements/outstanding-debt`.
- `OverdueRefundWarning` trên `/partner`:
  - Có khoản quá hạn: `role="alert"`, báo đang tạm ngừng nhận đơn mới, số khoản và số tiền.
  - Có khoản được tính vào khoá: nêu ngưỡng và số khoản hiện tính.
  - Chỉ có khoản còn hạn: `role="status"`, nêu hạn gần nhất theo giờ Việt Nam.
  - Không có gì cần xử lý, đang tải hoặc lỗi tải: không hiện.
- Du khách đặt tour của Operator đang bị chặn thấy thông báo riêng (`tour_booking.operator_bookings_suspended`).
- Trang tài khoản của Administrator hiện Operator đang bị khoá theo BR-217 để mở khoá; mở xong quay về danh sách vì tài khoản không còn trong phạm vi.

## Tiêu chí nghiệm thu
Test các trạng thái trên, proxy (thiếu cookie, sai role, chuyển tiếp đúng), thông báo cho Du khách. `npm test`, lint, typecheck, build PASS.
