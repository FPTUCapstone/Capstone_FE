# Provider workspace — navigation & booking list UX (DRAFT, chờ duyệt)

- **Repo:** `tripmate---intelligent-travel-atlas` (Web). **Actor:** Service Provider. **Platform:** WEB_ONLY.
- **Màn hình:** #103 `/provider/bookings` (UC-78), #105 `/provider/statements` (UC-82, chỉ ẩn điều hướng).
- **Trạng thái:** ĐÃ TRIỂN KHAI (2026-12-07, chủ dự án cho phép làm luôn) trên branch hiện tại `feat/stay-service-quick-picker-ux`, chưa commit. Chưa có mã ticket TM.

## 1. Bối cảnh

Provider hiện có 2 mục menu: Yêu cầu đặt dịch vụ, Bảng kê hoa hồng. Đối tác thật chưa phát sinh doanh thu nên #105 toàn số 0 và không có hành động. Sidebar thu gọn chỉ hiện icon, khó nhận biết. Trang #103 có lúc hiện "Đang tải…" kèm "0 yêu cầu trên hệ thống".

## 2. Quyết định đã có (người dùng, 2026-12-07)

1. Ẩn #105 bằng **feature flag**, giữ nguyên code và route.
2. Phạm vi spec này chỉ gồm sidebar và trang #103. Trang Tổng quan (`/provider/overview`) **ngoài phạm vi**, cần UC hoặc screen ID được duyệt riêng.

## 3. Mâu thuẫn cần chủ sở hữu phạm vi xác nhận

- `docs/WEB_SCOPE_MATRIX.md` ghi UC-82 / screen #105 là `WEB_ONLY` của Service Provider, trạng thái `MISSING_IMPLEMENTATION`, UC-81/82 `PENDING_APPROVAL`.
- Ẩn #105 là **lệch tạm thời** so với UC-82. Cần ghi nhận ai xác nhận và khi nào bật lại.
- `specs/to-monthly-commission-payment-web-spec.md` mô tả mục "Hoa hồng & Thanh toán" cho Tour Operator ở `/partner/commission-statements`. Đó là actor khác, không bị ảnh hưởng.

## 4. Phạm vi thay đổi

### 4.1 Feature flag cho #105
- Thêm một cờ build-time, mặc định **tắt** (tên đề xuất `NEXT_PUBLIC_PROVIDER_COMMISSION_STATEMENTS_ENABLED`; theo mẫu cờ đang dùng trong repo nếu có).
- Cờ tắt: `ProviderSidebar` không render mục `statementsTab`; truy cập trực tiếp `/provider/statements` chuyển hướng về `/provider/bookings`.
- Cờ bật: hành vi như hiện tại.
- Không đổi API BFF, không xóa component W105, giữ test W105 hiện có.

### 4.2 Sidebar
- Mục điều hướng luôn có nhãn chữ ở chế độ mở rộng; ở chế độ thu gọn có `title` và `aria-label` (đã có `title`).
- Hardcode tên khách sạn và mã POI trong `ProviderSidebar.tsx` (`Hội An Riverside Heritage`, `POI-DANANG-0042`, địa chỉ) **không đúng** với đối tác đăng nhập (màn hình thật là "Sai Gon Menlon"). Cần lấy từ dữ liệu phiên/profile. **Cần xác nhận nguồn dữ liệu** trước khi sửa.
- Tên đối tác bị cắt ở header: thêm `title` hiển thị đầy đủ khi hover.

### 4.3 Trang #103 `ServiceBookingRequestsView`
- Khi `isLoading`, không hiển thị "N yêu cầu trên hệ thống"; hiển thị placeholder hoặc ẩn.
- Thêm timeout cho yêu cầu để không kẹt spinner vô hạn; hết hạn chuyển sang trạng thái lỗi có nút thử lại (trạng thái lỗi và retry đã có ở dòng ~633).
- Khi `reloadToken` hoặc bộ lọc đổi, đặt lại `isLoading=true` và xóa `errorMessage` trước khi gọi.
- Empty state có hướng dẫn hành động: kiểm tra lịch trống và giá (liên kết tới `/provider/availability`).
- Bốn thẻ thống kê: không đổi trong spec này (thu gọn thành tab có số đếm để lại spec sau).

## 5. Ngoài phạm vi
Trang Tổng quan; tab có số đếm; nút Xác nhận/Từ chối ngay trên dòng; thông báo đẩy; thay đổi API.

## 6. Tiêu chí nghiệm thu
1. Cờ tắt: sidebar chỉ có mục Yêu cầu đặt dịch vụ; `/provider/statements` chuyển về `/provider/bookings`.
2. Cờ bật: sidebar và trang #105 hoạt động như trước; test W105 vẫn xanh.
3. Trang #103 không bao giờ hiển thị "0 yêu cầu trên hệ thống" khi đang tải.
4. Yêu cầu treo quá ngưỡng timeout hiện lỗi và nút thử lại.
5. Empty state hiện hướng dẫn kèm liên kết.
6. `npm run lint && npm run typecheck && npm run build` xanh; có test mới cho 1, 3, 4.

## 7. Rủi ro / lưu ý
- Working tree đang có thay đổi chưa commit ở `app/provider/layout.tsx`, `app/provider/availability/page.tsx` và nơi khác. Phải tạo branch từ baseline sạch, không ghi đè các thay đổi này.
- Chưa xác minh nguyên nhân gốc của spinner kẹt trên môi trường dev (có thể do BFF hoặc BE không phản hồi). Cần xem log Vercel hoặc Network trước khi kết luận chỉ là thiếu timeout.
- Số liệu mô phỏng và banner "đang chờ đồng bộ" ở #105 không tìm thấy trong `src/features/hotel-service-provider` bằng từ khóa; cần truy nguồn nếu muốn bỏ.

## 8. Bước tiếp theo
Chờ duyệt spec → xác nhận §3 và §4.2 → tạo branch → viết `plans/<TASK_ID>-plan.md`.

## 9. Kết quả triển khai (worktree sạch từ origin/develop)
- Branch `feat/provider-hide-commission-and-booking-loading`, chưa commit, chưa có mã ticket TM.
- Cờ: `src/features/hotel-service-provider/featureFlags.ts` (`NEXT_PUBLIC_PROVIDER_COMMISSION_STATEMENTS_ENABLED`, mặc định tắt, build-time). Áp dụng ở `ProviderWorkspaceShell.tsx` và `app/provider/statements/page.tsx` (redirect).
- `ServiceBookingRequestsView.tsx`: `isLoading` dẫn xuất từ khóa yêu cầu; timeout 20s hiện lỗi và nút thử lại; số yêu cầu hiện `…` khi đang tải.
- §4.2 (sidebar): không thực hiện. `ProviderSidebar.tsx` là code không được import; `ProviderWorkspaceShell` trên develop đã lấy dữ liệu từ profile.
- Kiểm tra: `eslint`, `tsc --noEmit` sạch; `vitest src/features/hotel-service-provider` 76/76 pass; `npm run build` thành công.
- Còn lại: xác nhận phạm vi UC-82 với chủ sở hữu; empty state trang booking vẫn dẫn tới mục ẩn với Hotel (ngoài phạm vi, chưa sửa).

## 10. Bổ sung theo luồng Service Provider (cùng PR)
- **Empty state và liên kết header theo loại đối tác:** Hotel dẫn tới `/provider/stays` ("Quản lý lưu trú"); các loại khác giữ dịch vụ và lịch trống. Loại đối tác truyền qua `ProviderCategoryContext` từ `ProviderWorkspaceShell`.
- **Số đếm "Chờ xác nhận":** một yêu cầu phụ (`status=PendingConfirmation`, `pageSize=1`) lấy `totalCount`, hiện thành badge trên tab, không phụ thuộc bộ lọc đang chọn; làm mới theo `reloadToken`. Lỗi lấy số đếm bị bỏ qua (không hiện badge).
- **Banner nhắc việc:** khi có yêu cầu chờ và tab đang không phải "Chờ xác nhận", hiện banner kèm nút chuyển sang bộ lọc chờ xác nhận. Thay cho trang Tổng quan mà không cần màn hình mới.
- **Không làm nút Xác nhận/Từ chối ngay trên dòng:** quyết định liên quan tiền và công suất, từ chối bắt buộc có lý do; giữ bước xem chi tiết (yêu cầu đặc biệt, thông tin khách) ở W104. Hàng chờ đã có SLA và nút "Xem xét" nổi bật.
- **Vẫn để ngoài phạm vi:** trang Tổng quan `/provider/overview` (cần UC hoặc screen ID được duyệt); badge số đếm trên menu bên trái.
