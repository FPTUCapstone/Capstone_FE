# Kế hoạch triển khai · Web

P = src/features/public/pois, U = src/features/admin/update-poi. Bám thứ tự PLAN.md tại POI_DETAIL. Mỗi bước thêm test đỏ cạnh tệp, chạy npx vitest run với đường dẫn test, sau đó npm test.

| Task | Tệp | Đạt khi |
|---|---|---|
| T05 | app/api/pois/categories/route.ts, route.test.ts | sau BE, bỏ mẫu 100, lỗi có retry, không N+1 |
| T06 | POI_DETAIL/mock.html | duyệt 345 đủ, thiếu, lỗi và mobile |
| T14 | app/api/admin/pois/[id]/guide/route.ts và [revisionId]/[action]/route.ts, U/UpdatePoiPage.tsx, U/PoiGuideEditor.tsx, U/PoiGuideEditor.test.tsx | phân quyền hai lớp, giữ input 409, diff, preview, restore, contact và tips vẫn chạy |
| T15 | P/types/poi.ts, P/services/poiApi.ts, P/services/poiApi.test.ts, app/api/pois/[id]/route.ts | cũ, mới, lỗi khối, đổi ID |
| T16 | P/components/PoiDetailPage.tsx, PoiGallery.tsx, PoiSummary.tsx, PoiActions.tsx, PoiDetailPage.test.tsx | 0/1/2/5/6+ ảnh, focus, lỗi ảnh, 4,5 và copy |
| T17 | P/components/PoiGuide.tsx, PoiDetailPage.test.tsx | khối thiếu, giá và giờ Việt Nam, quyền CTA |
| T18 | P/components/PoiNearby.tsx | timeout, retry, abort, khoảng cách, không GPS |
| T19–20 | P/components/PoiDetailPage.tsx, PoiRelated.tsx | tách nguồn review, ẩn catalogue trống và bản nháp |

T22–26 kiểm pilot, npm test, npm run lint, npm run typecheck, npm run build. Đo 320/390/768/1440, bàn phím, tương phản, 404/409, metadata, p95, smoke sau khôi phục. Chờ duyệt phát hành.
T14 bổ sung liên kết theo ID tại src/features/admin/create-poi/CreatePoiPage.tsx.

## Google Maps
1. Viết test liên kết, form contact, proxy. Bổ sung helper Google Maps, kiểu POI, poiApi, PoiDetailPage, PoiContactSection và update-poi-proxy.
2. Chạy Vitest, lint, typecheck, build và Chrome. Kiểm tra nguồn CID, link riêng, Place ID, nhập sai, xóa và tọa độ dự phòng.
