# TM-246: Banner cảnh báo khoản nợ chưa thu hồi trên dashboard Tour Operator (BR-189), phần FE

Trạng thái: APPROVED bởi Mai Nguyễn Tiến Đạt, 09/12/2026. Spec BE: `Capstone_BE/specs/TM-246-operator-debt-warning-spec.md` (BE PR #304).

## Phạm vi
- BFF `GET /api/v1/operator/payout-settlements/outstanding-debt` (route Next + proxy, kiểm role TourOperator, chuyển tiếp token) tới BE cùng đường dẫn.
- Component `OperatorDebtWarning` gắn trên `/partner` (`OperatorDashboard`), phía trên "Tác vụ nhanh".
- Có nợ (`hasOutstandingDebt`): hiện số tiền còn nợ, ngày khoá dự kiến (giờ Việt Nam), số ngày còn lại, link "Xem đối soát và thanh toán" tới `/partner/commission-statements`.
- Còn ≤ 5 ngày: `role="alert"` và tiêu đề "Tài khoản sắp bị khoá tự động"; còn 0 ngày: "trong hôm nay". Còn nhiều hơn 5 ngày: `role="status"`.
- Không có nợ, đang tải hoặc lỗi tải: không hiện gì, không chặn dashboard.

## Ngoài phạm vi
Đổi BR-189, trang chi tiết nợ, push/email, Mobile.

## Tiêu chí nghiệm thu
Test: không nợ, có nợ (status), ≤ 5 ngày (alert), 0 ngày, lỗi tải, cờ `false` kèm ngày cũ, link; proxy: thiếu cookie, sai role, chuyển tiếp đúng. `npm test`, lint, typecheck, build PASS.
