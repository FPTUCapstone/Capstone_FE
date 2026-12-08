# TM-242 — Tour Operator: checklist bắt đầu nhận khách trên dashboard

- Jira: [TM-242](https://tripmate-capstone.atlassian.net/browse/TM-242)
- Actor / nền tảng: Tour Operator / Web
- Use case: UC-35 Create Tour Package, UC-37 Submit Tour for Approval; điều kiện kênh payOS cho thanh toán trực tiếp
- Trạng thái: người dùng cho phép thực hiện tuần tự theo đề xuất ngày 09/12/2026

## Vấn đề

`/partner` chỉ có "Tác vụ nhanh" và lưới liên kết. Operator mới không biết phải làm gì trước, trong khi gửi duyệt tour bị chặn nếu kênh payOS chưa `Ready` (`payment_channel_not_ready`).

## Căn cứ hiện trạng (develop @ `870ea9c2`)

- Dashboard chỉ mở sau khi ký hợp đồng TripMate (`PartnerRouteGuard`), nên checklist bắt đầu từ bước sau ký.
- `GET` kênh của Operator trả `NotConnected` khi chưa có kênh (`GetOperatorPaymentChannelQueryHandler`), không trả 404.
- Hợp đồng với khách hàng là tuỳ chọn: `CreateTourBookingCommandHandler` chỉ kiểm khi Operator có hợp đồng, nên không đưa vào checklist.

## Phạm vi

Khối "Bắt đầu nhận khách trên TripMate" đặt dưới phần đầu dashboard:

| # | Bước | Xong khi | Chưa xong hiển thị | Link |
|---|---|---|---|---|
| 1 | Kết nối kênh thanh toán payOS | kênh `Ready` | nhãn trạng thái kênh (`CHANNEL_LABELS`) | `/partner/payment-settings` |
| 2 | Tạo gói tour đầu tiên | có ≥ 1 tour | "Chưa xong" | `/partner/tours/new` |
| 3 | Gửi tour để xét duyệt | có tour không còn `Draft` | "Chưa xong" | `/partner/tours` |
| 4 | Có tour được duyệt | có tour `Approved` hoặc `Published` | "Chưa xong" | `/partner/tours` |

- Hiện "Đã xong n/4 bước". Bước chưa xong đầu tiên được đánh dấu `aria-current="step"`. Bước đã xong không hiện link.
- Ẩn cả khối khi đủ 4 bước, khi đang tải, hoặc khi tải lỗi. Dashboard vẫn hiển thị bình thường.
- Dùng service sẵn có `getChannel` và `getOperatorTours`. Không đổi API.

## Ngoài phạm vi

Hợp đồng với khách hàng (tuỳ chọn), Mobile, nút ẩn thủ công.

## Tiêu chí nghiệm thu

- Test: Operator mới (0/4); kênh chờ xác minh (payOS vẫn là bước hiện tại); tour bị từ chối tính là đã gửi nhưng chưa được duyệt; đủ 4 bước thì ẩn; tải lỗi thì ẩn.
- `npm test`, `npm run lint`, `npm run typecheck`, `npm run build` PASS.
