# Plan: Bỏ dẫn đường, bản đồ POI chỉ để biết khoảng cách (Web)

Spec: `specs/poi-distance-info-spec.md`.

| # | Việc | File | Kiểm tra |
|---|------|------|----------|
| 1 | Dịch vụ tuyến: hai hồ sơ `walking`/`driving`, bỏ các bước chỉ dẫn | `services/poiDirections.ts` | `poiDirections.test.ts` |
| 2 | Khung "Khoảng cách đến đây": tính 2 tuyến song song, chọn dòng để vẽ, giờ đến dự kiến, bỏ nút dẫn đường và cảnh báo | `components/PoiDirectionsPanel.tsx` | `PoiDirectionsPanel.test.tsx` |
| 3 | Bản đồ và trang: bỏ `navigation`, `pedestrianZone`, `?navigate=1`, màn dẫn đường; đổi nút đầu trang | `PoiDetailMapboxView.tsx`, `PoiDetailPage.tsx`, `PoiActions.tsx` | `PoiDetailMapboxView.test.tsx`, `PoiDetailPage.test.tsx` |
| 4 | Xóa mã chỉ dùng cho dẫn đường; giữ hàm khoảng cách đường chim bay | xóa `PoiNavigationDialog*`, `PoiDetailPage.navigation.test.tsx`, `pedestrianZones*`; `poiNavigationProgress.ts` → `straightDistance.ts` | `straightDistance.test.ts` |
| 5 | Kiểm tra cục bộ | — | `npm test`, `npm run lint`, `npm run typecheck`, `npm run build` |
