# TM-240 — Provider: nội dung màn rỗng Yêu cầu đặt dịch vụ theo ngữ cảnh lọc

- Jira: [TM-240](https://tripmate-capstone.atlassian.net/browse/TM-240)
- Actor / nền tảng: Service Provider / Web
- Use case: UC-78 View Service Booking Requests
- Trạng thái: duyệt bởi người dùng ngày 09/12/2026 (bỏ bước duyệt plan riêng vì thay đổi nhỏ)

## Vấn đề

`/provider` chuyển thẳng tới `/provider/bookings`. Khi danh sách rỗng, màn hình luôn hiện
"Không tìm thấy yêu cầu đặt dịch vụ nào / … phù hợp với điều kiện tìm kiếm hoặc bộ lọc hiện tại",
kể cả khi Provider mới chưa lọc gì. Các nút đi tiếp theo loại Provider đã có từ commit `1949be9e`;
chỉ tiêu đề và câu mô tả sai ngữ cảnh.

## Phạm vi

| Tình huống | Tiêu đề | Mô tả | Nút |
|---|---|---|---|
| Không lọc, Provider dịch vụ (xe, nhà hàng) | Chưa có yêu cầu đặt dịch vụ nào | Yêu cầu của khách sẽ hiện ở đây khi dịch vụ của bạn đang hoạt động và đã mở lịch trống. | Giữ nguyên: "Tạo / Chỉnh sửa dịch vụ & ảnh", "Mở lịch dịch vụ" |
| Không lọc, Provider lưu trú | Chưa có yêu cầu đặt dịch vụ nào | Yêu cầu của khách sẽ hiện ở đây khi thông tin lưu trú của bạn đang mở nhận yêu cầu. | Giữ nguyên: "Quản lý thông tin lưu trú" |
| Đang lọc (từ khoá, trạng thái hoặc ngày) | Giữ nguyên | Giữ nguyên | Giữ nguyên: "Đặt lại bộ lọc" |

"Đang lọc" dùng cùng điều kiện `hasActiveFilters` (theo bộ lọc đã áp dụng) đang quyết định nút.
Có chuỗi tiếng Anh tương ứng khi Provider chọn EN. Không đổi API, route hay nút.

## Ngoài phạm vi

- Phân biệt "chưa tạo dịch vụ" với "đã có dịch vụ nhưng chưa có khách" (cần thêm lời gọi API).
- Kênh payOS cho Provider (TM-231).

## Tiêu chí nghiệm thu

- Ba tình huống trên hiện đúng tiêu đề, mô tả và nút; có test tự động (EN và một case VI).
- `npm test`, `npm run lint`, `npm run typecheck`, `npm run build` PASS.

## File ảnh hưởng

- `src/features/hotel-service-provider/components/w103/ServiceBookingRequestsView.tsx`
- `src/features/hotel-service-provider/resources/vi.ts`, `resources/en.ts`
- `src/features/hotel-service-provider/__tests__/W103BookingRequests.test.tsx`
