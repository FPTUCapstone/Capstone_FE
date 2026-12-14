# Kịch bản UAT Web: UC-10 Chuyến nhiều ngày (2–4 ngày)

- **Repo:** `Capstone_FE` (`feature/uc10-multi-day-trips-web`)
- **Mục đích:** Kiểm thử nghiệm thu trên Web trước khi mở PR và trước khi bật cờ `NEXT_PUBLIC_MULTI_DAY_TRIPS_ENABLED=true` trên Vercel.
- **Lưu ý triển khai:** Merge vào `develop` sẽ triển khai lên production (Vercel) ngay. Trong khi BE giữ `Trips__Enabled=false`, Vercel phải giữ `NEXT_PUBLIC_MULTI_DAY_TRIPS_ENABLED=false` (hoặc không đặt).

---

## Phần A — Kiểm thử an toàn khi cờ TẮT (mặc định production ngay sau merge)

Điều kiện: `NEXT_PUBLIC_MULTI_DAY_TRIPS_ENABLED` không đặt hoặc bằng `false`.

| Mã | Màn hình / Luồng | Thao tác | Kết quả mong đợi |
| --- | --- | --- | --- |
| W-OFF-1 | `/plan` | Mở `/plan` với tài khoản Du khách | Không hiển thị bộ chọn `1 ngày \| 2 ngày \| 3 ngày \| 4 ngày`, không có ô Tên chuyến đi, không có ô Nơi ở, không có danh sách giờ từng ngày. Nút gửi vẫn là `"Tạo lịch trình tối ưu"`. |
| W-OFF-2 | `/plan` (lịch 1 ngày) | Lập lịch trình 1 ngày bình thường | Gọi `POST /api/v1/scheduling-requests`, hành vi 1 ngày giữ nguyên 100% (bao gồm `Khung giờ nhanh`, `InfeasibleScheduleDialog` khi 422, và polling lời giải thích AI). |
| W-OFF-3 | `/itineraries` (đọc chuyến sẵn có) | Đăng nhập tài khoản UAT có sẵn chuyến (VD: `tr05`, `tripId` 1, 2, 3) và mở `/itineraries` | Gọi `GET /api/v1/itineraries?groupTrips=true`. Mỗi chuyến nhiều ngày hiển thị gọn **1 dòng** với badge `{dayCount} ngày`, khoảng ngày (`dd/MM – dd/MM`), không hiện tổng giờ kiểu `60g`. Lịch 1 ngày giữ nguyên. |
| W-OFF-4 | `/itinerary/[id]` (xem chuyến sẵn có) | Bấm mở một chuyến từ `/itineraries` | Tải `GET /api/v1/trips/{tripId}`, hiện thanh tổng quan chuyến + tab `Ngày 1…N`, badge `Trễ X p` trên ngày có `lateMinutes > 0`, banner `unplacedPlaces` (nếu có). Chuyển qua lại giữa các tab ngày mượt mà. |
| W-OFF-5 | `/itinerary/[id]` (thành viên nhóm, `canManage=false`) | Thành viên nhóm mở 1 ngày thuộc chuyến (BE trả `403 trip.access_denied` cho `GET /trips/{id}`) | Ẩn im lặng phần tổng quan chuyến & tab ngày, **không** hiển thị banner lỗi hay nút "Thử tải lại thông tin chuyến"; ẩn nút sửa và hộp gợi ý thêm điểm. |
| W-OFF-6 | `/itineraries` (thành viên nhóm) | Thành viên nhóm xem dòng 1 ngày thuộc chuyến trên `/itineraries` | Hiện badge `Ngày {dayNo}/{dayCount}` kèm giờ trong ngày và số điểm của riêng ngày đó. |
| W-OFF-7 | Nhóm du lịch (`CreateGroupDialog`) | Mở hộp thoại tạo nhóm du lịch trên tài khoản có cả lịch 1 ngày và ngày thuộc chuyến nhiều ngày | Các ngày thuộc chuyến nhiều ngày (`tripId != null`) **không** xuất hiện trong danh sách chọn; chỉ lịch 1 ngày (`canManage && tripId == null`) được chọn. |
| W-OFF-8 | Chia sẻ lịch (`ShareItineraryDialog`) | Mở hộp thoại chia sẻ lịch trong tin nhắn | Vẫn cho chia sẻ từng ngày; các ngày thuộc chuyến có nhãn `(Ngày k/N)` rõ ràng. |
| W-OFF-9 | Hộp gợi ý "Thời gian còn nhiều" (PR #323) | Trên một ngày nháp còn nhiều thời gian rảnh (`canManage=true`), bấm "Thêm" hoặc "Không" | Hỏi 1 lần cho mỗi ngày nháp, gọi `POST /api/v1/itineraries/{id}/fill-prompt/close`; không còn tag "Bắt buộc" (đổi thành "Bạn chọn"). |

---

## Phần B — Kiểm thử đầy đủ khi cờ BẬT (`NEXT_PUBLIC_MULTI_DAY_TRIPS_ENABLED=true`)

Điều kiện: BE đã bật `Trips__Enabled=true` (môi trường test/staging hoặc local) và Web chạy với `NEXT_PUBLIC_MULTI_DAY_TRIPS_ENABLED=true`.

| Mã | Kịch bản | Thao tác | Kết quả mong đợi |
| --- | --- | --- | --- |
| W-F1 | Tạo chuyến 2–4 ngày chuẩn | Trên `/plan`, chọn `3 ngày`, nhập tên chuyến (tùy chọn), chọn điểm xuất phát, khu vực khám phá, Nơi ở (tùy chọn từ danh sách lưu trú), chỉnh giờ từng ngày (1–16h cùng ngày), bấm `"Tạo lịch trình 3 ngày"` | Gửi `POST /api/v1/trips` kèm header `Idempotency-Key`. Nhận `201` và chuyển thẳng tới `/itinerary/{days[0].itineraryId}` với đủ 3 tab ngày. *(Lưu ý: thời gian tạo chuyến 4 ngày cần ghi nhận thực tế trên môi trường có BE bật cờ.)* |
| W-F2 | Nơi ở từ link `/plan?stayPoiId=...` | Mở `/plan?stayPoiId=<id>`, sau đó chuyển từ `1 ngày` sang `2 ngày` | Ô Nơi ở tự điền khách sạn đó, hiển thị ghi chú tuyến đi qua nơi ở; bấm `"Bỏ chọn"` hoặc `"Đổi"` hoạt động bình thường. |
| W-F3 | Giảm số ngày & cắt điểm muốn ghé | Chọn `4 ngày` và tích 15–20 điểm muốn ghé, sau đó chuyển sang `2 ngày` rồi `1 ngày` | Mỗi lần giảm đều cắt về tối đa `6 × số ngày` (12 rồi 6), luôn giữ điểm khám phá chính và hiện `FeedbackAlert` thông báo số điểm đã giảm. |
| W-F4 | Validate giờ từng ngày | Ở chế độ nhiều ngày, nhập Ngày 2 `20:00` → `08:00` (qua đêm) hoặc `< 1h` / `> 16h` rồi bấm tạo | Chặn ngay ở FE với lỗi tiếng Việt rõ ràng cho từng ngày, không gửi API. |
| W-F5 | Lỗi `422` không xếp được lịch | Tạo chuyến với ràng buộc quá chặt để BE trả `422 planning.constraints_infeasible` kèm `dayNo` | Hiện `FeedbackAlert` tiếng Việt nêu rõ **"Ngày {dayNo}"**. **Không** gọi `previewSchedulingRequest`, **không** mở `InfeasibleScheduleDialog`. |
| W-F6 | Lỗi trùng điểm giữa các ngày (F6) | Trên trang chi tiết POI (`/pois/[id]`), mở `AddPoiToItinerary` (chọn ngày `(Ngày k/N)`) hoặc trên `/itinerary/[id]` thêm một điểm đã nằm ở ngày khác của cùng chuyến | BE trả `422 trip.place_used_on_another_day`; UI hiện lỗi tiếng Việt nêu rõ tên điểm và đang ở `Ngày {dayNo}`, không treo, không trắng trang. |
| W-F7 | Chấp nhận cả chuyến & cảnh báo ngày vượt giờ | Mở Ngày 1 (nháp, không trễ) khi Ngày 3 (nháp) có `lateMinutes > 0`, bấm `"Chấp nhận cả chuyến"` | Mở hộp thoại xác nhận liệt kê `"Ngày 3: trễ X phút"`. Bấm `"Quay lại"` không gọi API; bấm `"Vẫn chấp nhận cả chuyến"` gọi `POST /api/v1/itineraries/{id}/accept` rồi tự tải lại `GET /api/v1/trips/{tripId}` để tất cả tab chuyển sang `Đang hoạt động`. |
| W-F8 | Khóa chấp nhận khi đang tải / tải lại chuyến lỗi | Khi `GET /trips/{id}` đang tải hoặc gặp `500`/mạng (kể cả sau khi sửa 1 ngày rồi `reload()` lỗi) | Thanh tab vẫn giữ nguyên (nếu đã có trước đó), hiện banner + nút `"Thử tải lại thông tin chuyến"`, nút chấp nhận bị **khóa** (`Đang tải thông tin chuyến…` / `Chờ tải thông tin chuyến`) cho tới khi tải lại thành công. |
| W-F9 | Ngày `Completed` / `Cancelled` | Mở 1 ngày thuộc chuyến ở trạng thái `Completed` hoặc `Cancelled` | Ẩn nút Chấp nhận, Tạo lại, Chỉnh sửa thứ tự; hiện banner chỉ xem. Nếu API vẫn trả `422 itinerary.invalid_state`, hiện `"Lịch trình này đã hoàn tất hoặc đã hủy nên không thể thay đổi."` và tải lại. |
| W-F10 | Retry `503` & đếm ngược `429` | Giả lập `503` rồi bấm thử lại ngay (không sửa form); giả lập `429` kèm `Retry-After` | Thử lại sau `503` gửi **đúng `Idempotency-Key` cũ**; gặp `429` hiện thông báo kèm nút gửi bị khóa đếm ngược `Thử lại sau Xs`. |
| W-F11 | Responsive Mobile & Desktop | Mở `/plan`, `/itineraries`, `/itinerary/[id]` ở độ rộng ~375px và ~1440px | Thanh tab `Ngày 1…N` cuộn ngang gọn trên mobile, các ô giờ từng ngày không tràn khung, nút thao tác rõ ràng. |
