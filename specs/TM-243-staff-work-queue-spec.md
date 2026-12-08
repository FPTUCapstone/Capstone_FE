# TM-243 — Staff dashboard: hiện số việc đang chờ

- Jira: [TM-243](https://tripmate-capstone.atlassian.net/browse/TM-243)
- Actor / nền tảng: Staff / Web
- Use case: UC-49/50 duyệt hồ sơ Tour Operator, UC-59/60 kiểm duyệt tour, UC-57 theo dõi chuyến đang diễn ra
- Trạng thái: người dùng cho phép thực hiện tuần tự theo đề xuất ngày 09/12/2026

## Vấn đề

`/admin/staff` (`StaffDashboardView`) chỉ có lưới module cố định. Staff phải mở từng màn mới biết có việc gì đang chờ.

## Phạm vi

Thêm khối "Việc đang chờ" trên lưới module, gồm 3 ô. Mỗi ô tải độc lập từ API danh sách sẵn có và hiển thị `totalCount`:

| Ô | Nguồn | Link |
|---|---|---|
| Hồ sơ Tour Operator chờ duyệt | `/api/admin/tour-operator-applications?page=1&status=Pending` (hàm mới `fetchPendingOperatorApplicationCount`) | `/admin/tour-operator-applications` |
| Tour chờ kiểm duyệt | `fetchModerationQueue({ page: 1, keyword: '' })` | `/admin/tours/reviews` |
| Chuyến đi có cảnh báo chưa xử lý | `fetchActiveTrips({ …default, alertState: 'WithOpenAlerts' })` | `/admin/trips/active?alertState=WithOpenAlerts` (màn này đã đọc `alertState` từ URL) |

- Trạng thái của từng ô:
  - Đang tải: "…".
  - Lỗi: "—" kèm dòng "Không tải được". Các ô khác không bị ảnh hưởng.
  - Có việc chờ (lớn hơn 0): viền màu nhấn.
- `fetchPendingOperatorApplicationCount` chỉ nhận `totalCount` là số nguyên không âm. Nếu không đúng thì báo lỗi, không coi là 0.
- Không đổi API phía BE.

## Ngoài phạm vi

- Dashboard Administrator.
- Các hàng đợi khác: khiếu nại, hoàn tiền, claim lưu trú.

## Tiêu chí nghiệm thu

- Test:
  - Hiện đúng 3 số và 3 link.
  - Mỗi ô gọi API với tham số đúng.
  - Một ô lỗi không ảnh hưởng hai ô còn lại.
  - Hiện "…" khi đang tải.
  - `fetchPendingOperatorApplicationCount`: trả về đúng số khi thành công; báo lỗi khi thiếu `totalCount` và khi nhận 403.
- `npm test`, `npm run lint`, `npm run typecheck`, `npm run build` PASS.
