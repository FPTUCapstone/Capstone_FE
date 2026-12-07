# Provider workspace — commission entry & booking list UX

- **Repo:** `Capstone_FE` (Web). **Actor:** Service Provider (Hotel, Vehicle, Restaurant). **Platform:** WEB_ONLY.
- **Màn hình:** #103 `/provider/bookings` (UC-78); #105 `/provider/statements` (UC-82, chỉ ẩn điều hướng).
- **Trạng thái:** ĐÃ TRIỂN KHAI trong PR #274, chờ review. Chưa có mã ticket TM.

## 1. Bối cảnh
Đối tác thật chưa phát sinh doanh thu nên Bảng kê hoa hồng chỉ hiện số 0 và không có hành động. Trang Yêu cầu đặt dịch vụ có lúc hiện "Đang tải…" kèm số 0, và dùng câu chữ riêng cho đặt phòng với cả đối tác thuê xe và nhà hàng.

## 2. Quyết định (chủ dự án)
1. Ẩn #105 bằng **feature flag**, giữ nguyên code và route.
2. Không làm trang Tổng quan mới; thay bằng huy hiệu và banner nhắc việc ngay trong trang #103.
3. Không làm nút Xác nhận/Từ chối trên dòng: quyết định liên quan tiền và công suất, từ chối bắt buộc có lý do; giữ bước xem chi tiết ở W104.

## 3. Mâu thuẫn cần chủ sở hữu phạm vi xác nhận
- `docs/WEB_SCOPE_MATRIX.md` ghi UC-82 / #105 là `WEB_ONLY` của Service Provider (`MISSING_IMPLEMENTATION`, UC-81/82 `PENDING_APPROVAL`). Ẩn #105 là lệch tạm thời, cần xác nhận người duyệt và thời điểm bật lại.

## 4. Phạm vi thay đổi
### 4.1 Cờ cho #105
- `NEXT_PUBLIC_PROVIDER_COMMISSION_STATEMENTS_ENABLED` (build-time, mặc định tắt; có trong `.env.example`).
- Tắt: mục menu ẩn; `/provider/statements` chuyển về `/provider/bookings`. Bật: như cũ.

### 4.2 Trang #103 `ServiceBookingRequestsView`
- `isLoading` dẫn xuất từ khóa yêu cầu (bộ lọc, trang, `reloadToken`).
- Đang tải: số yêu cầu và 4 thẻ KPI hiện `…`; lỗi hoặc timeout: hiện `—`; không hiện số 0 giả.
- Timeout 20 giây chuyển sang trạng thái lỗi có nút Thử lại.
- Huy hiệu số yêu cầu chờ xác nhận trên tab (một yêu cầu phụ `status=PendingConfirmation&pageSize=1`) và banner nhắc việc khi đang xem tab khác.
- Header và empty state theo loại đối tác qua `ProviderCategoryContext`: Hotel → `/provider/stays`; Vehicle/Restaurant → dịch vụ và lịch trống.
- Câu chữ tiếng Việt trung tính theo dịch vụ: "mã yêu cầu", "yêu cầu đặt dịch vụ" (thay "mã đặt phòng", "yêu cầu đặt phòng") cho ô tìm kiếm và trạng thái trống.

### 4.3 Giá trị `category`
Đã đối chiếu mã nguồn BE: `/api/v1/provider/profile` trả `ServiceProvider.ServiceCategory` = `Hotel` | `Vehicle` | `Restaurant`; tài khoản tạo với `Vehicle Rental` được lưu thành `Vehicle` (`AccountProvisioningHandler`). Chưa đối chiếu dữ liệu đã triển khai.

## 5. Ngoài phạm vi
Trang Tổng quan `/provider/overview` (cần UC hoặc screen ID được duyệt); huy hiệu trên menu; nút quyết định ngay trên dòng; thay đổi API; các chuỗi "đặt phòng" ở trang chi tiết W104 (thuộc luồng khách sạn, chưa rà cho thuê xe và nhà hàng).

## 6. Tiêu chí nghiệm thu
1. Cờ tắt: menu không có hoa hồng cho Hotel, Vehicle, Restaurant; `/provider/statements` chuyển về bookings. Cờ bật: menu hiện lại.
2. Không bao giờ hiện số 0 trong số yêu cầu và thẻ KPI khi đang tải hoặc lỗi.
3. Timeout 20 giây hiện lỗi và nút Thử lại.
4. Huy hiệu và banner hiện đúng số chờ xác nhận; nút banner chuyển sang bộ lọc chờ xác nhận.
5. Empty state và nút header đúng theo loại đối tác.
6. Không còn chữ "đặt phòng" ở ô tìm kiếm và trạng thái trống.
7. `npm run lint`, `npm run typecheck`, `npm run build`, `npm test` xanh; có test cho 1–5.

## 7. Bằng chứng
- Test: `ProviderWorkspaceShell.test.tsx` (menu, nhãn vai trò và cờ cho 3 loại đối tác; tải và timeout), `W103BookingRequests.test.tsx` (huy hiệu, banner, empty state theo loại đối tác).
- Hình chụp từ app thật chạy với backend giả cục bộ (không nằm trong repo): Hotel, Vehicle, Restaurant ở các trạng thái có dữ liệu, trống, đang tải, timeout, mobile 390px; kiểm tra `/provider/statements` chuyển hướng.

## 8. Rủi ro / lưu ý
- Backend giả chỉ chứng minh hành vi giao diện; chưa kiểm tra với BE và dữ liệu thật trên môi trường dev.
- Yêu cầu phụ lấy số đếm thêm một lời gọi nhẹ mỗi lần tải.
- Chưa kiểm tra thủ công bằng bàn phím và trình đọc màn hình.
