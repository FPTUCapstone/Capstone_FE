# Spec: Chỉ đường riêng tới POI trên Web (POI-DIRECTIONS-WEB) — v0.2, ĐÃ DUYỆT 21/12/2026

Repo: Capstone_FE, base `develop` @ `0f5caa1d`. Branch dự kiến: `feat/poi-directions-fullscreen`. Không đụng BE/Mobile.
Kế thừa spec POI-DETAIL-MAPBOX v1.0 (19/12/2026, FE#346). Nghiên cứu nguồn ngoài lưu ở workspace bàn giao (`work/research-20261221/README.md`).

## 0. Nguồn và quyết định

- Report 3 non-V2 bản Drive (SHA-256 `7aa4f361…`):
  - Bảng UC, UC-12: "For an authenticated Traveler, POI information additionally supports itinerary planning and route navigation."
  - Mục 3.3.3 UC-12: nút trên chi tiết POI chỉ có [Add to Itinerary], [Show on Map], [View Commercial Service].
  - Mục 3.3.4 UC-13: dẫn đường theo lịch trình Active, chỉ Mobile; BR-28 cần lịch trình Active và quyền vị trí.
- Quyết định chủ đồ án 21/12/2026:
  - QĐ-1: Khách xem được chi tiết POI và bản đồ.
  - QĐ-2: Không dùng Google Maps hay ứng dụng bản đồ ngoài.
  - QĐ-3: Cho dẫn đường riêng tới một POI, kể cả khi POI không thuộc lịch trình.
  - QĐ-4: Bản đồ có vị trí hiện tại và tuyến tối ưu tới POI.
  - QĐ-5: **Khách xem được tuyến** (đường vẽ, quãng đường, thời gian); chỉ **"Bắt đầu dẫn đường"** cần đăng nhập Traveler.
  - QĐ-6: Xe máy vẫn dùng Mapbox (tính theo đường ô tô) kèm **cảnh báo giờ cấm xe ở phố đi bộ**; không thêm nút Google Maps.
- Lệch nguồn cần xác nhận (người duyệt SRS): mục 3.3.3 chưa có nút chỉ đường. Dẫn đường riêng ở spec này **không phải UC-13**:
  không tạo phiên dẫn đường, không đổi lịch trình, không gợi ý đổi tuyến UC-15, nên BR-28 không áp dụng.

## 1. Hiện trạng (develop `0f5caa1d`)

- `PoiDetailMapboxView.tsx`: bản đồ cao 260px ở cột phải; `PoiDirectionsPanel` có Đi bộ / Xe máy / Ô tô và nút
  "Chỉ đường từ vị trí của tôi"; lấy vị trí một lần (`getCurrentPosition`); vẽ tuyến, quãng đường, thời gian.
- Chỉ đường hiện cho mọi người, kể cả khách (`PoiDetailPage.tsx:167`).
- `poiDirections.ts`: Mapbox Directions `geometries=geojson&overview=full`, chưa lấy chỉ dẫn từng bước.
- Đăng nhập: `useWebSession()` (vai trò `Traveler`), `withReturnUrl()` → `/sign-in?returnUrl=…`.

## 2. Phạm vi

IN

1. **Hai mức: xem tuyến và dẫn đường**
   - **Xem tuyến** (mọi người, kể cả khách): chọn phương tiện, bấm "Xem tuyến từ vị trí của tôi", thấy đường vẽ,
     quãng đường, thời gian. Giữ hành vi hiện có của FE#346.
   - **Bắt đầu dẫn đường** (chỉ Traveler): mở màn dẫn đường riêng (mục 3).
     - Khách bấm → `/sign-in?returnUrl=/pois/{id}?navigate=1`; đăng nhập Traveler xong quay lại và tự mở màn dẫn đường.
     - Tour Operator / Staff / Administrator: không có nút "Bắt đầu dẫn đường" (vẫn xem tuyến được).
2. **Bản đồ nhỏ trên trang (mọi người)**
   - Quyền vị trí **đã được cấp từ trước** (Permissions API = `granted`) và khoảng cách đường chim bay ≤ 50 km:
     tự hiện vị trí hiện tại, tuyến tối ưu (mặc định Xe máy), quãng đường và thời gian.
   - Khoảng cách > 50 km: hiện "Bạn đang cách điểm này khoảng X km", không vẽ tuyến (người dùng đang lên kế hoạch từ xa).
   - Chưa cấp quyền hoặc không có Permissions API: **không** tự bật hộp xin quyền khi vừa mở trang; giữ nút "Xem tuyến".
3. **Màn dẫn đường riêng** (Traveler; điện thoại phủ toàn màn hình, máy tính là hộp thoại gần toàn màn hình)
   - URL giữ `?navigate=1` để nút Back đóng màn; phím Esc cũng đóng.
   - Theo dõi vị trí liên tục (`watchPosition`) khi màn đang mở; đóng màn thì dừng.
   - Giữ màn hình sáng bằng Screen Wake Lock (nếu trình duyệt hỗ trợ); khi trang bị ẩn rồi hiện lại (`visibilitychange`):
     xin lại wake lock, lấy vị trí mới, tính lại tiến trình. Dòng nhắc: "Giữ màn hình mở trong khi đi để vị trí được cập nhật."
   - Tuyến tối ưu = tuyến nhanh nhất Mapbox trả về cho phương tiện đã chọn.
   - Chỉ dẫn tiếp theo bằng tiếng Việt (`steps=true&language=vi`), quãng đường còn lại, giờ dự kiến đến,
     danh sách các bước (thu gọn được).
   - Camera bám theo người dùng; người dùng kéo bản đồ thì ngừng bám đến khi bấm "Về vị trí của tôi".
   - Lệch tuyến: cách tuyến > 60 m trong 3 lần định vị liên tiếp → tự tính lại tuyến, tối đa 1 lần mỗi 30 giây
     (cùng ngưỡng UC-13 trên Mobile: `offRouteThresholdMeters = 60`, `offRouteConsecutiveFixes = 3`, `routeRequestCooldown = 30s`).
   - Đến nơi: trong 50 m, độ chính xác ≤ 30 m → "Bạn đã đến {tên POI}", dừng theo dõi (cùng `ArrivalDetector` Mobile).
   - Nút "Kết thúc" đóng màn và xoá tuyến.
4. **Cảnh báo xe máy và phố đi bộ** (QĐ-6)
   - Khi chọn Xe máy: luôn hiện "Tuyến xe máy được ước tính theo đường ô tô, có thể khác đường thực tế."
   - Cấu hình tĩnh `pedestrianZones` (bản đầu: lõi phố cổ Hội An — Trần Phú, Nguyễn Thái Học, Bạch Đằng, khu Chùa Cầu;
     đa giác chốt trong plan). POI nằm trong vùng:
     - Trên trang chi tiết, gần địa chỉ: "Phố cổ hạn chế xe máy và ô tô theo khung giờ, thường 9:00–11:00 và 15:00–21:30.
       Nên gửi xe bên ngoài rồi đi bộ vào."
     - Khi xem tuyến / dẫn đường bằng Xe máy hoặc Ô tô: hiện cảnh báo trên; nếu giờ Việt Nam hiện tại nằm trong khung
       thì nhấn mạnh "Đang trong giờ hạn chế xe".
   - Khung giờ lấy từ cẩm nang địa phương, chưa có văn bản chính thức → câu chữ dùng "thường", không khẳng định tuyệt đối.
5. **Lỗi bằng tiếng Việt**: giữ các lỗi của spec 19/12 và thêm: mất tín hiệu khi đang đi → "Đang tìm lại vị trí…",
   giữ vị trí cuối. Lỗi không làm hỏng bản đồ hay trang.
6. Test Vitest cho hàm tính tiến trình, vùng phố đi bộ, dịch vụ Directions, component và luồng quyền.

OUT: giọng nói; chọn điểm xuất phát tuỳ ý; nhiều điểm dừng; tuyến thay thế; giao thông thời gian thực (`driving-traffic`);
tự dẫn tới bãi gửi xe; lưu hay gửi vị trí lên BE; phiên dẫn đường / gắn với lịch trình (UC-13); Google Maps; POI drawer.

## 3. Thiết kế

- `poiDirections.ts`: thêm `steps=true&language=vi`; kết quả thêm `steps: { instruction, distanceMeters, location }[]`.
- Hàm thuần mới `poiNavigationProgress.ts`: khoảng cách tới tuyến, bước tiếp theo, quãng còn lại, lệch tuyến
  (đếm lần liên tiếp + thời gian chờ), đến nơi. Hàm thuần `pedestrianZones.ts`: POI có trong vùng không, giờ hiện tại có
  trong khung không.
- Component mới `PoiNavigationDialog.tsx` (một instance Mapbox riêng), dùng lại phần chọn phương tiện của `PoiDirectionsPanel`.
- Kiểm vai trò bằng `useWebSession()`; URL đăng nhập bằng `withReturnUrl()`.
- Vị trí chỉ dùng trong trình duyệt, không lưu, không gửi lên BE. Không lưu kết quả Directions (Mapbox Terms §2.10.1).

## 4. Tiêu chí nghiệm thu

1. Khách bấm "Xem tuyến" → thấy tuyến, quãng đường, thời gian, không bị bắt đăng nhập.
2. Khách bấm "Bắt đầu dẫn đường" → trang đăng nhập; đăng nhập Traveler xong → quay lại đúng POI, màn dẫn đường tự mở.
3. Tour Operator / Staff / Administrator xem được tuyến nhưng không có "Bắt đầu dẫn đường".
4. Đã cấp quyền, cách ≤ 50 km: mở trang thấy ngay vị trí và tuyến, không có hộp xin quyền; > 50 km chỉ thấy khoảng cách.
5. Màn dẫn đường: vị trí cập nhật khi di chuyển; chỉ dẫn và quãng còn lại đổi theo; lệch tuyến → tính lại
   (≤ 1 lần / 30 giây); đến nơi → thông báo và dừng theo dõi; ẩn rồi mở lại trang → tiếp tục được.
6. Chùa Cầu (356) với Xe máy: có cảnh báo phố cổ; trong khung giờ có dòng "Đang trong giờ hạn chế xe".
7. Back / Esc / "Kết thúc" đóng màn, dừng `watchPosition`, nhả wake lock.
8. Trang POI không có liên kết `google.com/maps`.
9. `npm run lint`, `npm run typecheck`, test liên quan, `npm run build` đạt; thử thật trên Vercel preview bằng điện thoại.

## 5. Rủi ro

- iOS Safari dừng trang khi khoá màn hình hoặc chuyển app; wake lock chỉ giữ màn hình sáng, không chạy nền được.
- Mapbox không có profile xe máy; cảnh báo chỉ giảm rủi ro, không làm tuyến đúng hơn.
- Khung giờ phố cổ đến từ nguồn không chính thức và có thể đổi theo mùa, lễ.
- Mỗi lần tính lại tuyến là một request Mapbox Directions (100.000 request/tháng miễn phí); thời gian chờ 30 giây giới hạn số request.

## 6. Câu hỏi còn lại

1. Ngưỡng 50 km để tự vẽ tuyến trên bản đồ nhỏ.
2. Phương tiện mặc định: Xe máy.
