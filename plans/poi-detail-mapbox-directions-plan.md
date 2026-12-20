# Plan: POI-DETAIL-MAPBOX — v1.0, ĐÃ DUYỆT 19/12/2026

Spec: `specs/poi-detail-mapbox-directions-spec.md`. Mỗi task: test đỏ → code → xanh → tự rà hai lượt.

| # | Task | File | Kiểm chứng | Xong khi |
|---|---|---|---|---|
| T1 | Baseline | — | `npm ci`; `npx vitest run src/features/public/pois` | Xanh trên develop sạch |
| T2 | Hàm gọi Directions (test trước) | `services/poiDirections.ts`, `services/poiDirections.test.ts` | vitest file | URL/profile đúng; parse km, phút; null + lý do cho 401/403/422/NoRoute/mạng; abort ném lại |
| T3 | Khung chỉ đường (test trước) | `components/PoiDirectionsPanel.tsx` + test | vitest file | Chọn phương tiện, xin vị trí, hiện kết quả, từng lỗi, xóa tuyến |
| T4 | Vẽ tuyến trên bản đồ | `components/PoiDetailMapboxView.tsx` + test | vitest file | Thêm source/layer, marker người dùng, fit bounds, dọn khi xóa/unmount |
| T5 | Bỏ Google Maps, nối nút "Chỉ đường" | `PoiActions.tsx`, `PoiDetailPage.tsx`, `PoiDetailPage.test.tsx` | vitest POI | Không còn `google.com/maps`; nút cuộn và kích hoạt chỉ đường |
| T6 | Xác minh | — | lint, typecheck, vitest POI, build; thử trình duyệt với token local nếu có | Đạt §4 của spec |
| T7 | Bàn giao | handoff ở workspace | — | Trình chủ đồ án: merge / PR / giữ / bỏ |
