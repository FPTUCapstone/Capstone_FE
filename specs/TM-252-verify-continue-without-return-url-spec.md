# TM-252: Đăng ký xong bấm Continue ở trang Firebase không còn báo "Xác minh thất bại"

Nguồn: Jira TM-252, UC-01; tiếp nối `specs/TM-245-guest-signup-return-url-spec.md` (mục bổ sung 11/12/2026). Người dùng yêu cầu sửa trực tiếp ngày 11/12/2026.

## Hiện trạng
Trang xử lý mặc định của Firebase tự áp mã rồi mở `continueUrl`. TM-245 chỉ nhận ra bước này khi có `returnUrl`. Đăng ký Du khách thường, gửi lại email và đăng ký Tour Operator mở `/verify-email` (hoặc `?flow=operator`) nên bị báo "Xác minh thất bại" dù email đã xác minh.

## Thay đổi
- `verificationContinuePath({ flow, returnUrl })` tạo `continueUrl` có dấu `step=continue`. Ba nơi gửi email dùng chung hàm này.
- `/verify-email?step=continue`, không có `mode` và `oobCode` → "Tiếp tục đăng nhập". Không khẳng định email đã xác minh, không gọi Firebase/Backend.
- Không có `returnUrl` thì câu mô tả không nhắc "quay lại trang đang xem".
- Có `mode` hoặc `oobCode` nhưng sai/thiếu, hoặc mở `/verify-email` trơn → vẫn "Xác minh thất bại".
- Email gửi trước bản này có `returnUrl` vẫn chạy như TM-245. Email cũ không có `returnUrl` vẫn gặp màn thất bại, người dùng đăng nhập bình thường.

## Ngoài phạm vi
Action URL trên Firebase Console, luồng `operator-mobile`, API.

## Tiêu chí nghiệm thu
- Test ba nơi gửi email, hàm tạo đường dẫn và màn `/verify-email`.
- `npm test`, lint, typecheck, build PASS.
- Email thật: đăng ký → link → Continue → "Tiếp tục đăng nhập" → đăng nhập được.
