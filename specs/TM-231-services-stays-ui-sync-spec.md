# TM-231 — Đồng bộ giao diện Lưu trú với Thuê xe / Nhà hàng (Web Traveler)

Trạng thái: người dùng giao làm và cấp quyền thực hiện ngày 12/12/2026 (duyệt sau qua báo cáo).

## Vấn đề

Ba tab của "Dịch vụ" dùng chung thanh `TravelServicesTabs` nhưng phần thân lệch nhau:

| Hạng mục | `/services?category=…` | `/stays` |
|---|---|---|
| Khung trang | `max-w-6xl`, `py-8` | `max-w-7xl`, `py-4` (rộng hơn thanh tab `max-w-6xl`) |
| Đầu trang | Hero: nhãn, tiêu đề lớn, mô tả, ô tìm kiếm bên phải | Thanh công cụ nhỏ: chữ "Lưu trú", bộ lọc, ô tìm kiếm full width |
| Dòng kết quả | "Tìm thấy N …" phía trên lưới | Số đếm nằm cạnh tiêu đề |
| Thẻ | Ảnh `h-44`, badge góc trên, `p-5`, chân thẻ có giá + nút | Ảnh `h-36`, badge góc dưới, `p-3.5`, nút full width |
| Đang tải / rỗng / lỗi | Khung xương, thẻ rỗng, hộp lỗi | Spinner, thẻ rỗng khác chữ, hộp lỗi khác |
| Tiêu đề tab trình duyệt | "Dịch vụ du lịch — …" | Không có metadata (lấy tiêu đề mặc định) |
| Trang chi tiết | Có thanh tab, `max-w-6xl` | Không có thanh tab, `max-w-7xl` |

Nguồn gốc: `/services` dựng ở `755220f5` (29/11), `/stays` thu gọn riêng ở `81ed7e92` (04/12).

## Phạm vi

1. Tách thành phần dùng chung `TravelServiceCatalogUi.tsx` (khung trang, hero, dòng kết quả, khung xương, rỗng, lỗi, thẻ, ảnh thẻ, badge trạng thái).
2. Khung theo `DESIGN.md` §4.2: `max-w-7xl px-4 sm:px-6 lg:px-8`, `py-8`, lưới `gap-6`; áp cho thanh tab, danh mục, chi tiết của cả ba tab; trang "Yêu cầu của tôi" giữ `max-w-5xl` nhưng cùng padding.
3. `/stays` dùng hero, dòng kết quả (bộ lọc trạng thái nằm ở đây), thẻ cùng cấu trúc với Thuê xe/Nhà hàng.
4. Metadata cho `/stays`, `/stays/[id]`, `/stays/requests`.
5. `/stays/[id]` có thanh tab như `/services/[id]`.

## Ngoài phạm vi

- Không đổi API, luồng nghiệp vụ, câu chữ nghiệp vụ (thông báo thanh toán, trạng thái).
- Phân trang khác nhau giữ nguyên (API `/stays` dùng con trỏ `beforeId`, API dịch vụ dùng trang).
- Không đổi Mobile.

## Tiêu chí nghiệm thu

- Ở 1440px, mép trái thanh tab, hero và lưới thẻ thẳng hàng trên cả 3 tab.
- Thẻ Lưu trú và thẻ Thuê xe cùng chiều cao ảnh, vị trí badge, padding, kiểu chữ tiêu đề, chân thẻ có nút chính bên phải.
- Bộ lọc "Tất cả / Đang nhận yêu cầu / Chưa mở nhận yêu cầu" và "Dùng làm điểm xuất phát" vẫn hoạt động.
- 390px: không tràn ngang, ô tìm kiếm xuống dòng dưới tiêu đề.
- Test hiện có của `StaysUiFlow`, `commercial-services` vẫn PASS; lint, typecheck, build PASS.
