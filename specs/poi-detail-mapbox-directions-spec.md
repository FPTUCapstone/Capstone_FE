# Spec: Chỉ đường bằng Mapbox trên trang chi tiết POI (POI-DETAIL-MAPBOX) — v1.0, ĐÃ DUYỆT 19/12/2026

Repo: Capstone_FE, base `develop` @ bc158ff7. Branch: `feat/poi-detail-mapbox-seed`. Không đụng BE/Mobile.

## 1. Hiện trạng
- `PoiDetailMapboxView.tsx` đã vẽ bản đồ Mapbox (marker, zoom) trong thẻ "Vị trí và tọa độ".
- Google Maps còn ở hai chỗ: nút "Chỉ đường" (`PoiActions.tsx`, `google.com/maps/dir`) và nút "Mở Google Maps"
  (`PoiDetailPage.tsx`, `googleMapsDestination`).
- `scheduling/utils/mapboxDirections.ts` gọi Mapbox Directions từ trình duyệt bằng token `pk.`, nhưng chỉ trả hình học,
  không có quãng đường/thời gian.
- Mobile dùng Mapbox; không có Google Maps ở POI.

## 2. Phạm vi
IN
1. Bỏ hai liên kết Google Maps trên trang chi tiết POI công khai.
2. Nút "Chỉ đường" cuộn tới bản đồ và bắt đầu chỉ đường trong trang.
3. Bản đồ có khung chỉ đường: chọn Đi bộ / Xe máy / Ô tô, bấm "Chỉ đường từ vị trí của tôi"; trình duyệt xin quyền vị trí;
   gọi Mapbox Directions (`walking` / `driving` / `driving`, giống Mobile, xe máy là ước tính trên đường ô tô); vẽ tuyến,
   marker vị trí hiện tại, fit bounds; hiện quãng đường (km/m) và thời gian ước tính; nút "Xóa tuyến".
4. Trạng thái lỗi bằng tiếng Việt: từ chối quyền vị trí, trình duyệt không hỗ trợ, hết thời gian định vị, không tìm được
   tuyến, xa quá giới hạn Mapbox, lỗi mạng/token. Lỗi không làm hỏng bản đồ hay trang.
5. Test Vitest cho hàm gọi Directions và cho component (mock `mapbox-gl`, `navigator.geolocation`, `fetch`).

OUT: chỉ đường từng bước (turn-by-turn), giọng nói, chọn điểm xuất phát tùy ý, đổi màn quản trị "Liên kết Google Maps"
(BE vẫn giữ trường `googleMapsUrl/googlePlaceId`; trang công khai không dùng nữa — có thể dọn ở task sau), POI drawer
và các trang khác.

## 3. Thiết kế
- File mới `src/features/public/pois/services/poiDirections.ts`:
  `fetchPoiRoute(from, to, profile, token, signal) → { line: LngLat[]; distanceMeters; durationSeconds } | null`.
  `GET https://api.mapbox.com/directions/v5/mapbox/{profile}/{lng,lat;lng,lat}?geometries=geojson&overview=full&alternatives=false&access_token=…`.
  Trả `null` khi HTTP lỗi, `code !== 'Ok'`, thiếu route/hình học hợp lệ. AbortError ném lại để caller bỏ qua.
  Kết quả lỗi kèm lý do (`'no-route' | 'too-far' | 'refused' | 'network'`) để chọn câu thông báo.
- `PoiDetailMapboxView` nhận thêm `directionsRequest?: number` (tăng mỗi lần bấm "Chỉ đường" ở đầu trang) và hiển thị
  `PoiDirectionsPanel` dưới bản đồ. Lớp GeoJSON `poi-route` + layer line màu `#103B39`; marker người dùng riêng.
  Hủy request khi đổi phương tiện, bấm lại, unmount (AbortController).
- `navigator.geolocation.getCurrentPosition` với `enableHighAccuracy: true`, `timeout: 10000`, `maximumAge: 60000`.
  Không lưu vị trí, không gửi lên BE.
- Không có token / WebGL / tọa độ sai → khung chỉ đường ẩn, giữ thông báo hiện có của bản đồ.
- `PoiActions`: "Chỉ đường" thành `<button>` gọi `onDirections()`; trang cuộn tới `#poi-location` rồi tăng `directionsRequest`.
- Xóa import `googleMapsDestination` khỏi trang công khai; `src/lib/poiGoogleMaps.ts` giữ lại vì màn quản trị còn dùng.

## 4. Tiêu chí nghiệm thu
1. Trang chi tiết POI không còn liên kết `google.com/maps`.
2. Bấm "Chỉ đường" → cuộn tới bản đồ, xin quyền vị trí, vẽ tuyến, hiện quãng đường + thời gian.
3. Đổi phương tiện → gọi lại đúng profile; request cũ bị hủy.
4. Mỗi lỗi ở §2.4 hiện đúng câu thông báo; bản đồ vẫn dùng được.
5. `npm run lint`, `npm run typecheck`, test POI liên quan, `npm run build` đạt.
