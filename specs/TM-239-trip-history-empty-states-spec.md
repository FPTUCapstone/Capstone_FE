# TM-239 — Empty state của Lịch sử chuyến đi

- Jira: [TM-239](https://tripmate-capstone.atlassian.net/browse/TM-239) — tạo ngày 09/12/2026. Branch: `feat/tm239-trip-history-empty-states`.
- Base: `origin/develop` `573c48ba` (đã gồm TM-232, TM-233).
- Trạng thái: **đã duyệt** 09/12/2026, mục 5 chọn phương án A.

## 1. Kết quả rà soát

| Màn (Traveler, Web) | Empty state hiện tại | Đánh giá |
|---|---|---|
| Lịch trình của tôi (`MyItinerariesPage`) | "Chưa có lịch trình" + câu dẫn lập lịch trình | Đạt |
| Địa điểm yêu thích (`FavoritePoisPage`) | Giải thích cách lưu + nút "Khám phá địa điểm" | Đạt |
| Khiếu nại sau chuyến (`MyPostTripComplaintsPage`) | Có tiêu đề và mô tả riêng | Đạt |
| **Lịch sử chuyến đi** (`TripHistoryView`, `/account/trips`) | Mọi tab và mọi trường hợp đều hiện "Chưa có chuyến đi nào" + "Không có chuyến đi nào phù hợp với bộ lọc hiện tại." | **Lệch** |

Hai vấn đề ở Lịch sử chuyến đi:

1. Traveler mới, chưa đặt bộ lọc nào, vẫn thấy câu "phù hợp với bộ lọc hiện tại". Câu này sai ngữ cảnh và không nói bước tiếp theo.
2. Tab mặc định là **Đã hoàn thành**. Từ TM-233, màn sau thanh toán ghi "Tìm lại vé trong **Chuyến đi của tôi**". Chuyến vừa đặt lại nằm ở tab **Sắp tới**, nên Traveler mở link sẽ thấy màn rỗng ở tab Đã hoàn thành.

## 2. Phạm vi

### Trong phạm vi

1. **Empty state theo ngữ cảnh** trong `TripHistoryView`:
   - **Có bộ lọc** (loại chuyến khác "Tất cả", hoặc có ngày bắt đầu/kết thúc): tiêu đề "Không có chuyến đi phù hợp", mô tả "Thử đổi hoặc xoá bộ lọc để xem thêm chuyến đi.", nút **"Xoá bộ lọc"** đặt lại loại chuyến về Tất cả và xoá khoảng ngày.
   - **Không có bộ lọc**, nội dung theo tab:

     | Tab | Tiêu đề | Mô tả | Nút |
     |---|---|---|---|
     | Sắp tới | Chưa có chuyến đi sắp tới | Đặt một tour hoặc tự lập lịch trình. Vé QR của tour đã đặt sẽ nằm ở đây. | Lập lịch trình thông minh · Khám phá tour (giữ 2 nút hiện có) |
     | Đã hoàn thành | Chưa có chuyến đi đã hoàn thành | Sau mỗi chuyến đi, bạn có thể xem lại và đánh giá ở đây. | Xem chuyến sắp tới (chuyển sang tab Sắp tới) |
     | Đã hủy | Không có chuyến đi nào bị hủy | Các chuyến đi đã hủy và tiến độ hoàn tiền sẽ hiện ở đây. | Không có nút |

2. **Mở đúng tab từ link** (cần chọn, xem mục 5).
3. Đặt chuỗi mới trong `src/features/trips/resources/en.ts`, theo cách file này đang chứa chuỗi tiếng Việt.
4. Cập nhật và bổ sung test trong `TripHistoryView.test.tsx`.

### Ngoài phạm vi

- Các màn đã đạt ở mục 1. Mobile. API/contract BE. Bố cục thẻ chuyến đi, bộ lọc, phân trang.

## 3. Giao diện

- Giữ khung empty state hiện có (`role="status"`, thẻ trắng, nút `#174B4A`). Chỉ đổi chữ và nút theo ngữ cảnh.

## 4. Tiêu chí nghiệm thu

1. Không bộ lọc, tab Sắp tới rỗng: đúng tiêu đề/mô tả, có 2 nút cũ.
2. Không bộ lọc, tab Đã hoàn thành rỗng: có nút "Xem chuyến sắp tới"; bấm thì chuyển tab và tải lại danh sách.
3. Tab Đã hủy rỗng: đúng nội dung, không có nút.
4. Có bộ lọc và rỗng: thấy "Không có chuyến đi phù hợp" và nút "Xoá bộ lọc"; bấm thì loại chuyến về Tất cả, khoảng ngày trống, danh sách tải lại.
5. Mục 5 theo phương án được chọn.
6. `npm test`, `npm run lint`, `npm run typecheck`, `npm run build` đều PASS.

## 5. Mở đúng tab — đã chọn A

- **A (đề xuất).** `/account/trips` nhận `?tab=upcoming|completed|cancelled`; giá trị khác thì bỏ qua. Link "Chuyến đi của tôi" ở màn sau thanh toán (TM-233) đổi thành `/account/trips?tab=upcoming`. Tab mặc định khi không có tham số giữ nguyên là **Đã hoàn thành**.
- **B.** Đổi tab mặc định của `/account/trips` thành **Sắp tới**. Ảnh hưởng mọi lối vào trang này, kể cả menu tài khoản.

## 6. File dự kiến chạm

- `src/features/trips/components/TripHistoryView.tsx`, `src/features/trips/components/TripHistoryView.test.tsx`, `src/features/trips/resources/en.ts`.
- Nếu chọn A: thêm `src/features/bookings/components/CheckoutResultView.tsx` và test của nó (chỉ đổi href).
