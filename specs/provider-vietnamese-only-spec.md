# Spec: Cổng Provider thuần tiếng Việt (chưa có mã TM)

Căn cứ: quyết định 08/12/2026 — giao diện Web/Mobile dùng tiếng Việt. Người dùng yêu cầu 10/12/2026: "đưa về thuần tiếng Việt", phạm vi chỉ cổng Provider, chưa mở Jira.

## Hiện trạng (đã đọc code trên `develop` @ `08aa7fa0`)
- Cổng `/provider/*` có nút VI/EN ở `ProviderWorkspaceShell.tsx`; lựa chọn lưu ở `localStorage` khoá `tripmate_provider_locale`.
- Có ~170 nhánh `isVi ? 'VI' : 'EN'` trong 7 tệp: `ProviderWorkspaceShell`, `ProviderServicesManager` (107), `ServiceBookingRequestsView` (22), `BookingDecisionOutcomeView` (15), `CommissionStatementsView` (7), `StatusBadge`, `utils/formatters.ts`; cộng `resources/en.ts` (337 dòng).
- **Chuỗi tiếng Anh lộ ra ngay cả khi đang ở chế độ VI:** `AccountProvisioningForm.tsx` dùng thẳng `hotelProviderEn.messages` (MSG01, MSG143, MSG127, thông báo lỗi theo mã).

## Phạm vi
1. Bỏ nút VI/EN khỏi header cổng Provider.
2. Khoá ngôn ngữ cổng Provider là tiếng Việt; bỏ đọc/ghi `tripmate_provider_locale` (giá trị `en` đã lưu của người dùng cũ không còn tác dụng).
3. Xoá các nhánh tiếng Anh trong 7 tệp trên, giữ nguyên nhánh tiếng Việt; xoá `ProviderLocaleContext` nếu không còn ai dùng.
4. `AccountProvisioningForm`: chuyển sang `hotelProviderVi.messages` (kiểm tra mọi khoá dùng có bản tiếng Việt).
5. Xoá `resources/en.ts` và export `hotelProviderEn` nếu không còn nơi nào import.
6. Sửa/xoá test chỉ kiểm tra bản tiếng Anh; thêm test: không còn nút EN, không còn chuỗi tiếng Anh ở màn rỗng, form tạo tài khoản hiện thông báo tiếng Việt.

## Ngoài phạm vi
Cổng Traveler, Operator, Staff, Admin, Public (`PublicNavigation`, `AdminNavigation`, `AccountWorkspaceShell` còn tài nguyên `en.ts` riêng); Mobile; nội dung do BE trả về; thuật ngữ vay mượn như "payOS", "QR".

## Tiêu chí chấp nhận
- `/provider/*` không còn nút EN; mọi chuỗi cổng Provider là tiếng Việt, kể cả form tạo tài khoản và thông báo lỗi.
- Người dùng có `tripmate_provider_locale=en` trong localStorage vẫn thấy tiếng Việt.
- `npm test`, `npm run lint`, `npm run typecheck`, `npm run build` PASS.
- Kiểm tra lại trên giao diện bằng `prov01`/`prov02` sau khi triển khai lên preview.

## Rủi ro
- Diff lớn (~170 nhánh). Làm theo từng tệp, chạy test sau mỗi tệp.
- `docs/WEB_SCOPE_MATRIX.md` hoặc test có thể còn tham chiếu song ngữ của Provider (UC-24 bilingual ở nhánh `codex/tm70-uc24-bilingual` là việc khác, chưa xác minh có chồng lấn).
