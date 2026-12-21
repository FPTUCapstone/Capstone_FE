# Plan: Chỉ đường riêng tới POI trên Web (POI-DIRECTIONS-WEB)

Spec: `specs/poi-directions-web-spec.md` (v0.2, duyệt 21/12/2026). Branch `feat/poi-directions-fullscreen` từ develop `0f5caa1d`.
Chủ đồ án yêu cầu làm liền mạch, không dừng duyệt giữa các bước; mỗi bước vẫn viết test trước.

| # | Việc | File | Kiểm chứng |
|---|---|---|---|
| 1 | Directions trả chỉ dẫn từng bước tiếng Việt | `services/poiDirections.ts` | `poiDirections.test.ts` |
| 2 | Hàm thuần tiến trình: khoảng cách tới tuyến, bước tiếp theo, quãng còn lại, lệch tuyến, đến nơi | `utils/poiNavigationProgress.ts` | `poiNavigationProgress.test.ts` |
| 3 | Vùng phố đi bộ + khung giờ hạn chế (giờ Việt Nam) | `utils/pedestrianZones.ts` | `pedestrianZones.test.ts` |
| 4 | Khung xem tuyến: đổi nhãn, tự xem tuyến khi quyền đã cấp và ≤ 50 km, nút "Bắt đầu dẫn đường" theo vai trò, cảnh báo xe máy/phố đi bộ | `components/PoiDirectionsPanel.tsx` | `PoiDirectionsPanel.test.tsx` |
| 5 | Màn dẫn đường riêng: watchPosition, banner, lệch tuyến, đến nơi, wake lock, Esc/Kết thúc | `components/PoiNavigationDialog.tsx` | `PoiNavigationDialog.test.tsx` |
| 6 | Nối vào trang: quyền theo vai trò, `?navigate=1`, đăng nhập với returnUrl, cảnh báo phố đi bộ cạnh địa chỉ | `PoiDetailMapboxView.tsx`, `PoiDetailPage.tsx` | `PoiDetailMapboxView.test.tsx`, `PoiDetailPage.test.tsx` |
| 7 | Kiểm tra cuối | — | `npm run lint`, `npm run typecheck`, vitest POI, `npm run build` |
