# TM-233 — Màn sau thanh toán: chỉ rõ vé QR dùng ở đâu

- Jira: [TM-233](https://tripmate-capstone.atlassian.net/browse/TM-233) — tạo ngày 08/12/2026. Branch: `feat/tm233-post-payment-ticket`.
- Base: `origin/develop` `3529581e` (đã gồm TM-232).
- Trạng thái: **đã duyệt** 08/12/2026.

## 1. Hiện trạng

`/checkout/result` (`CheckoutResultView`) ở trạng thái **đã thanh toán** đang có:

- thông tin giao dịch;
- 3 nút: "Xem vé điện tử" (`/bookings/{id}/ticket`), "Xem hoá đơn", "Về trang chủ".

Màn này chưa nói cho Traveler biết:

- vé QR dùng để làm gì và vào lúc nào (đưa cho Tour Operator quét check-in vào ngày khởi hành, UC-43);
- mở lại vé ở đâu (mục "Chuyến đi của tôi" trên Web, hoặc App khi đăng nhập cùng tài khoản, UC-29);
- link tải App, dù landing đã có `getAndroidDownloadUrl()`.

## 2. Phạm vi

### Trong phạm vi

1. Trạng thái **đã thanh toán** của `CheckoutResultView`: thêm khối "Dùng vé QR thế nào", đặt dưới bảng thông tin và trên các nút. Khối gồm 3 dòng tiếng Việt:
   1. "Vé QR đã sẵn sàng. Mở bằng nút **Xem vé điện tử** bên dưới, hoặc trong App TripMate khi đăng nhập cùng tài khoản."
   2. "Vào ngày khởi hành, đưa mã QR cho Tour Operator quét để check-in."
   3. "Tìm lại vé bất cứ lúc nào trong **Chuyến đi của tôi**." Có link tới `/account/trips`.
2. Trong khối có link "Tải App TripMate" trỏ tới `androidDownloadUrl`. Nếu URL là `null` thì không hiện link này, ba dòng còn lại giữ nguyên.
3. Truyền `androidDownloadUrl` từ `app/checkout/result/page.tsx` (Server Component, gọi `getAndroidDownloadUrl()` có sẵn) qua `CheckoutResultPage` xuống `CheckoutResultView` bằng prop tuỳ chọn.
4. Test Vitest: khối chỉ có ở trạng thái đã thanh toán; có và không có link App; link `/account/trips` đúng đích.

### Ngoài phạm vi

- Các trạng thái khác: đặt cọc, chờ thanh toán, hết hạn, lỗi. Trạng thái đặt cọc đã có câu "Vé điện tử QR sẽ được phát hành ngay sau khi bạn tất toán đủ số dư", nên giữ nguyên.
- Màn vé (`BookingTicketView`), App Mobile, logic thanh toán và polling, API/contract BE.
- Đổi thứ tự hoặc kiểu dáng 3 nút hiện có.

## 3. Giao diện

- Giữ style hiện tại của màn: thẻ `rounded-2xl`, chữ `text-xs`, màu `#103B39`/teal. Không thêm thư viện.
- Khối là `<section aria-labelledby>`, tiêu đề "Dùng vé QR thế nào", nội dung là danh sách `<ol>`.
- Không khẳng định tên menu cụ thể trong App, vì chưa xác minh điểm vào màn vé trên Mobile.

## 4. Tiêu chí nghiệm thu

1. Booking đã thanh toán: thấy khối hướng dẫn với 3 dòng; link "Chuyến đi của tôi" trỏ `/account/trips`.
2. Có `androidDownloadUrl`: thấy link "Tải App TripMate" đúng URL. URL là `null`: không có link này.
3. Đặt cọc, chờ thanh toán, hết hạn, lỗi: không có khối này. Nội dung hiện có không đổi.
4. Các test sẵn có của `CheckoutResultView` vẫn PASS.
5. `npm test`, `npm run lint`, `npm run typecheck`, `npm run build` đều PASS.

## 5. File dự kiến chạm

- Sửa `app/checkout/result/page.tsx`, `src/features/bookings/components/CheckoutResultPage.tsx`, `src/features/bookings/components/CheckoutResultView.tsx`, `src/features/bookings/components/CheckoutResultView.test.tsx`.
