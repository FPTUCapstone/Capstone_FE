# Đặc tả kỹ thuật Web: UC-10 Chuyến nhiều ngày (2–4 ngày)

- **Repo:** `Capstone_FE` (Next.js App Router — đối chiếu bản `origin/develop` `5f3528ad`)
- **Tài liệu gốc:** `Capstone_BE/docs/UC-10-multi-day-trips-api-contract.md` và `Capstone_BE/specs/UC-10-multi-day-trips-spec.md` (bản `origin/develop`), cùng `Handoff/UC-10-web-mobile-prompt.md`
- **Trạng thái:** **ĐÃ DUYỆT** (14/12/2026 — bản 2 kèm 3 điểm bổ sung khi duyệt)

---

## 1. Mục tiêu & Phạm vi

Cho phép Du khách (`Traveler`) trên Web:
1. Lập chuyến đi nhiều ngày (2–4 ngày liên tiếp) trên `/plan` khi cờ giao diện được bật, hỗ trợ giờ từng ngày, nơi ở không bắt buộc, nghỉ trưa, ngân sách cả chuyến và tối đa `6 × số ngày` điểm muốn ghé.
2. Xem danh sách lịch trình đã gộp mỗi chuyến một dòng trên `/itineraries` (`groupTrips=true`).
3. Xem và thao tác chuyến nhiều ngày ngay trên `/itinerary/[id]` với thanh tổng quan chuyến + tab `Ngày 1…N`, cảnh báo vượt giờ theo ngày, danh sách điểm chưa xếp được, chấp nhận cả chuyến và bảo vệ chống bấm vào ngõ cụt trên ngày đã hoàn tất/hủy.
4. Hiển thị thông báo lỗi tiếng Việt tự ánh xạ theo `errorCode` cho toàn bộ mã lỗi mới.
5. Giữ nguyên 100% hành vi của lịch trình một ngày.

### Ngoài phạm vi (Không làm trong đợt này)
- Nhóm du lịch cho cả chuyến (chờ BE 4).
- Chuyển điểm giữa các ngày, thêm/bớt ngày sau khi tạo, xóa cả chuyến.
- Gợi ý khách sạn, chia sẻ hoặc đánh giá cả chuyến.
- Endpoint `trips/preview` (không tồn tại ở BE) và hộp thoại `InfeasibleScheduleDialog` cho chế độ nhiều ngày.
- Chỉnh sửa `Capstone_BE`, bật cờ `Trips__Enabled` trên Railway, hoặc làm phần `Capstone_Mobile`.

### Giới hạn đã biết
- **Lời giải thích AI sau khi tạo chuyến nhiều ngày:** Response `POST /api/v1/trips` (`TripResponse`) không có trường `explanationPending` như tạo lịch một ngày (`SchedulingResponseDto`), nên màn chi tiết sẽ không tự động polling làm mới lời giải thích AI sau khi tạo chuyến; du khách sẽ thấy câu mẫu cho tới khi tải lại trang. FE không tự chế cơ chế polling riêng cho trường hợp này.

---

## 2. Cơ chế cờ ẩn lối vào tạo chuyến nhiều ngày

Vì merge vào `develop` sẽ triển khai lên production (Vercel) ngay trong khi cờ BE `Trips__Enabled` đang tắt:

- **Biến môi trường build-time:** `NEXT_PUBLIC_MULTI_DAY_TRIPS_ENABLED=false` (khai báo trong `.env.example`, mặc định tắt nếu thiếu hoặc khác `'true'`). Khi muốn bật trên Vercel, đặt biến này bằng `true` và deploy lại.
- **Helper:** `src/features/scheduling/featureFlags.ts` → `isMultiDayTripsEnabled(value = process.env.NEXT_PUBLIC_MULTI_DAY_TRIPS_ENABLED): boolean` (theo đúng mẫu `src/features/hotel-service-provider/featureFlags.ts`).
- **Phạm vi ảnh hưởng của cờ:**
  - **Khi tắt (mặc định production):** Ẩn hoàn toàn bộ chọn số ngày (2–4 ngày) và các trường riêng của chuyến nhiều ngày trên `/plan`. Form lịch 1 ngày giữ nguyên 100%.
  - **Khi bật (`NEXT_PUBLIC_MULTI_DAY_TRIPS_ENABLED=true`):** Hiện bộ chọn `1 ngày | 2 ngày | 3 ngày | 4 ngày` trên `/plan`.
  - **Luôn bật (không phụ thuộc cờ):** Màn xem chuyến nhiều ngày trên `/itinerary/[id]` (`GET /api/v1/trips/{tripId}`), danh sách gộp `groupTrips=true` trên `/itineraries`, chấp nhận cả chuyến, khóa ngày `Completed`/`Cancelled`, và xử lý các mã lỗi mới — vì các API đọc và sửa phía BE đã hoạt động trên production.

---

## 3. Hợp đồng API & Kiểm tra kiểu runtime

Tất cả hàm gọi API và type guard nằm trong `src/features/scheduling/types/schedulingTypes.ts` và `src/features/scheduling/services/schedulingApi.ts`. Không dùng fake fallback khi API lỗi.

### 3.1. Mở rộng DTO hiện có (tương thích ngược)
- `ItinerarySummaryDto` (`GET /api/v1/itineraries`):
  - Thêm các trường tùy chọn/nullable: `tripId?: number | null`, `dayNo?: number | null`, `dayCount?: number | null`.
  - `listMyItineraries(page, pageSize, options)` thêm `groupTrips?: boolean`. Chỉ gửi `&groupTrips=true` khi `options?.groupTrips === true` (mặc định không gửi để `AddPoiToItinerary` vẫn liệt kê từng ngày).
- `ItineraryDetailDto` & `isValidItineraryDetailDto` (`GET /api/v1/itineraries/{id}` và mọi mutation trả về chi tiết):
  - Thêm và kiểm tra optional positive integer cho `tripId?: number | null`, `dayNo?: number | null`, `dayCount?: number | null`.

### 3.2. DTO và API mới cho Trip
- `POST /api/v1/trips` (`createTrip(payload, options)`):
  - Header bắt buộc: `Idempotency-Key: <guid>` và `Authorization: Bearer <token>` (kèm `credentials: 'include'`).
  - Body `CreateTripPayload`:
    ```ts
    {
      title?: string | null;
      startDate: string; // YYYY-MM-DD
      days: Array<{ startTime?: string; endTime?: string }>; // 2..4 phần tử
      timeZoneId: string; // 'Asia/Ho_Chi_Minh'
      startLatitude: number;
      startLongitude: number;
      startLocationName?: string | null;
      explorationLatitude: number;
      explorationLongitude: number;
      searchRadiusKm: number;
      endPoiId: number | null;
      lodgingPoiId: number | null;
      transportMode: TransportMode;
      budgetVnd: number | null;
      mandatoryPoiIds?: number[];
      restPreference: RestPreference;
      allowShorterVisits?: boolean; // mặc định false
      lunchBreak?: boolean;
    }
    ```
  - Trả về `201 Created` → kiểm tra runtime bằng `isValidTripResponseDto(body)` và trả về `TripResponseDto`.
- `GET /api/v1/trips/{tripId}` (`getTripById(tripId, options)`):
  - Kiểm tra `isValidItineraryId(tripId)` (số nguyên dương), hỗ trợ `AbortSignal`.
  - Trả về `200 OK` → kiểm tra runtime bằng `isValidTripResponseDto(body)`.
  - `401`, `403` (`trip.access_denied`), `404` (`trip.not_found`), `5xx` → ném `ItineraryHttpError` với thông điệp tiếng Việt cố định theo mã lỗi.

### 3.3. Ánh xạ mã lỗi tiếng Việt theo `errorCode`

> **Lưu ý về ngôn ngữ ProblemDetails:** `Capstone_BE` trả `title`/`detail` hầu hết bằng tiếng Anh, và `vietnameseText()` trong FE lọc bỏ chuỗi không có dấu tiếng Việt. Vì vậy FE **tự ánh xạ thông điệp tiếng Việt cố định theo `errorCode`** (và chỉ ghép thêm nội dung từ server khi `vietnameseText()` xác nhận chuỗi đó thực sự là tiếng Việt, ví dụ câu `"Cơ sở lưu trú chỉ có thể dùng làm điểm xuất phát."`).

| HTTP | `errorCode` / Header | Thông điệp tiếng Việt (FE tự định nghĩa) & Hành vi |
|---|---|---|
| `400` | Validation | `"Thông tin chuyến đi chưa hợp lệ. Vui lòng kiểm tra lại ngày, giờ từng ngày và các trường đã nhập."` (kèm lỗi trường tiếng Việt nếu có). |
| `403` | `trip.access_denied` | `"Bạn không có quyền xem chuyến đi này."` *(Trên `/itinerary/[id]`, gặp `403` sẽ ẩn im lặng phần chuyến — xem §4.2.1).* |
| `404` | (không mã, ở `POST /trips`) | `"Tính năng lập chuyến nhiều ngày hiện chưa được mở."` |
| `404` | `trip.not_found` | `"Không tìm thấy chuyến đi."` |
| `409` | `planning.idempotency_key_payload_mismatch` | `"Nội dung yêu cầu không khớp với lần gửi trước. Vui lòng bấm gửi lại."` (xóa key cũ để lần bấm tiếp sinh key mới). |
| `409` | `planning.generation_contended` | `"Hệ thống đang bận xử lý yêu cầu trước đó. Vui lòng thử lại sau giây lát."` (**giữ nguyên `Idempotency-Key`**). |
| `422` | `trip.lodging_unavailable` | `"Cơ sở lưu trú đã chọn hiện không khả dụng hoặc trùng với địa điểm tham quan. Vui lòng chọn nơi ở khác."` |
| `422` | `planning.constraints_infeasible` (kèm `dayNo` nếu có) | - Có `dayNo`: `"Ngày ${dayNo} không thể xếp lịch với các ràng buộc hiện tại. Hãy thử giảm số ngày, mở rộng bán kính, tăng ngân sách hoặc điều chỉnh điểm muốn ghé."`<br>- Không có `dayNo`: `"Không thể xếp lịch cho chuyến đi với các ràng buộc hiện tại. Hãy thử giảm số ngày, mở rộng bán kính, tăng ngân sách hoặc điều chỉnh điểm muốn ghé."`<br>*(Nếu server trả chuỗi tiếng Việt hợp lệ qua `vietnameseText`, hiển thị kèm câu đó. **Chế độ nhiều ngày KHÔNG gọi `previewSchedulingRequest` và KHÔNG mở `InfeasibleScheduleDialog`.**)* |
| `422` | `trip.place_used_on_another_day` (kèm `poiId`, `dayNo`) | Ném `TripPlaceUsedOnAnotherDayError` (kế thừa `ItineraryHttpError`, giữ `poiId`, `dayNo`):<br>- Biết tên điểm: `Không thể thêm "${name}" vì địa điểm này đã nằm trong Ngày ${dayNo} của chuyến đi.`<br>- Không biết tên điểm: `Địa điểm này đã nằm trong Ngày ${dayNo} của chuyến đi. Mỗi địa điểm chỉ có thể xuất hiện ở một ngày.` |
| `422` | `itinerary.invalid_state` | `"Lịch trình này đã hoàn tất hoặc đã hủy nên không thể thay đổi."` *(câu chung áp dụng cho cả lịch một ngày và chuyến nhiều ngày)* + trên màn chi tiết tự tải lại trạng thái lịch (và chuyến nếu có). |
| `429` | `planning.generation_rate_limited`, `planning.generation_cooldown` + `Retry-After` | Đọc `Retry-After` (header số giây, fallback `body.retryAfterSeconds`):<br>- Có số giây `s`: `"Bạn vừa tạo lịch trình liên tiếp. Vui lòng chờ ${s} giây rồi thử lại."` + đếm ngược và khóa tạm nút gửi.<br>- Không có số giây: `"Bạn thao tác quá nhanh. Vui lòng chờ giây lát rồi thử lại."` |
| `503` | `planning.routing_provider_unavailable` | `"Dịch vụ tính quãng đường tạm thời gián đoạn. Vui lòng bấm thử lại sau giây lát."` (**giữ nguyên `Idempotency-Key`**). |
| `503` | `planning.generation_timeout` | `"Hệ thống chưa kịp xếp xong chuyến đi trong thời gian cho phép. Yêu cầu của bạn vẫn hợp lệ, vui lòng thử lại sau ít phút."` (**giữ nguyên `Idempotency-Key`**). |
| `503` | `planning.generation_temporarily_unavailable`, `planning.generation_rate_limiter_unavailable`, hoặc lỗi mạng | `"Hệ thống tạm thời quá tải hoặc không thể kết nối. Vui lòng bấm thử lại sau giây lát."` (**giữ nguyên `Idempotency-Key`**). |

---

## 4. Thiết kế màn hình & Hành vi chi tiết

### 4.1. Form tạo chuyến nhiều ngày (`/plan` — `CreateSchedulingRequestForm.tsx`)
Đối chiếu đúng cấu trúc `CreateSchedulingRequestForm.tsx` hiện tại trên `origin/develop` (`5f3528ad`): 2 cột Coastal Heritage (`Card 1: Hành trình`, `Card 2: Thời gian & Phương tiện`, `Card 3: Tùy chọn thêm` bên trái; `Bản đồ bán kính` + `Tóm tắt & CTA` bên phải; các hộp thoại `PlacePickerDialog`, `InfeasibleScheduleDialog`, `TravelServicesQuickDrawer`).

Chỉ bổ sung các phần dưới đây khi `isMultiDayTripsEnabled() === true`:

1. **Bộ chọn số ngày (trong Card 2 — Thời gian & Phương tiện):**
   - Nhóm nút chọn nhanh: `1 ngày` (mặc định), `2 ngày`, `3 ngày`, `4 ngày`.
   - Khi `dayCount === 1`: giữ nguyên 100% UI, `Khung giờ nhanh` (`TIME_SESSION_PRESETS`), cặp `TimeInputField` (`startTime` / `endTime` cho phép qua đêm tới 16h), `travelFeasibility`, `previewSchedulingRequest`, `InfeasibleScheduleDialog`, và payload `POST /api/v1/scheduling-requests`.
   - **Quy tắc giảm số ngày (áp dụng cho MỌI lần giảm: 4→3, 4→2, 3→2, 4/3/2→1):**
     - Giới hạn điểm muốn ghé mới là `nextLimit = 6 * nextDayCount`.
     - Nếu `mandatoryPois.length > nextLimit`: cắt `mandatoryPois` xuống còn `nextLimit` điểm (luôn ưu tiên giữ điểm khám phá chính `explorationPoi.poi` nếu đang nằm trong danh sách, kèm các điểm còn lại theo thứ tự đã chọn), đồng thời hiển thị `FeedbackAlert` tone `info` báo rõ số điểm đã được giảm cho phù hợp giới hạn mới (`tối đa ${nextLimit} điểm cho chuyến ${nextDayCount} ngày`).
   - Khi tăng từ `1 ngày` sang `2–4 ngày`: khởi tạo mảng `tripDayHours` gồm `N` phần tử mặc định `{ startTime: '08:00', endTime: '20:00' }` (hoặc giữ giờ đã sửa của các ngày trước đó nếu đang đổi giữa 2↔3↔4 ngày).
2. **Tên chuyến đi & Nơi ở (chỉ hiện khi `dayCount >= 2`, trong Card 1 — Hành trình của bạn):**
   - **Tên chuyến đi (`title`, không bắt buộc):** ô nhập tối đa 200 ký tự, placeholder `"VD: Đà Nẵng 3 ngày"`.
   - **Nơi ở (`lodgingPoiId`, không bắt buộc):**
     - Nút chọn mở `PlacePickerDialog` ở chế độ chỉ chọn **Cơ sở lưu trú** (`staysOnly`: dùng `GET /api/v1/stays`, chỉ cho chọn cơ sở thỏa `canUseStayStartPoint(stay)`).
     - Hiện tên khách sạn đã chọn kèm nút **Đổi** và **Bỏ chọn**.
     - Khi mở `/plan?stayPoiId=...` rồi chuyển sang `2–4 ngày`: nếu chưa chọn nơi ở, tự điền cơ sở lưu trú từ `stayPoiId` vào ô Nơi ở (vẫn cho đổi/bỏ chọn); nếu vẫn ở `1 ngày`, giữ nguyên điền vào điểm xuất phát như hiện tại.
     - Giải thích ngắn tuyến đi ngay dưới ô Nơi ở:
       - Có nơi ở: *Ngày 1: Xuất phát → Nơi ở · Ngày giữa: Nơi ở ↔ Nơi ở · Ngày cuối: Nơi ở → Điểm kết thúc (hoặc Điểm xuất phát).*
       - Không có nơi ở: *Mọi ngày đi và về điểm xuất phát (ngày cuối về điểm kết thúc nếu có).*
   - Công tắc **"Quay về điểm xuất phát khi kết thúc hành trình"** (`returnToStart`) và ô **Điểm kết thúc (`B`)** giữ nguyên để quyết định `endPoiId` cho ngày cuối (`returnToStart ? null : endPoi.poi.id`).
3. **Giờ từng ngày & Nghỉ trưa (chỉ hiện khi `dayCount >= 2`, trong Card 2):**
   - Ô `Ngày bắt đầu` (`startDate`) dùng chung, kèm nhãn dải ngày (`Ngày 1 (dd/MM) – Ngày N (dd/MM)`).
   - Ẩn phần `Khung giờ nhanh` và cặp giờ đơn; thay bằng danh sách `N` dòng cho `Ngày 1` … `Ngày N`:
     - Mỗi dòng hiển thị `Ngày k · Thứ ..., dd/MM`, 2 ô chọn `Giờ bắt đầu` và `Giờ kết thúc` (mặc định `08:00` – `20:00`), kèm thời lượng tính được (VD: `12 giờ`).
     - Nút **"Áp dụng giờ Ngày 1 cho tất cả các ngày"**.
     - Quy tắc kiểm tra từng ngày (khớp `CreateTripCommandValidator`):
       - Định dạng `HH:mm` hợp lệ.
       - **Phải kết thúc trong cùng ngày** (`endTime > startTime`, không cho phép qua đêm).
       - Thời lượng mỗi ngày từ **1 giờ đến 16 giờ** (60–960 phút).
       - Ngày 1 tại `days[0].startTime` phải sau thời điểm hiện tại theo múi giờ `Asia/Ho_Chi_Minh`.
   - Công tắc **Nghỉ trưa 45 phút (`lunchBreak`)**, khối **Phương tiện di chuyển chính (`transportMode`)** và nút mở `TravelServicesQuickDrawer` giữ nguyên.
   - Cảnh báo ước lượng 2 chiều trong ngày (`travelFeasibility`): chỉ hiển thị cho chế độ 1 ngày.
4. **Địa điểm muốn ghé & Ngân sách (Card 3 — Tùy chọn thêm):**
   - Giới hạn điểm muốn ghé động `maxMandatory = 6 * dayCount` (6 / 12 / 18 / 24). Cập nhật `planningPoiSelection.ts` và `PlacePickerDialog.tsx` nhận tham số `maxMandatory` / `maxSelectableCount` động (bỏ chuỗi hardcode `"Tối đa 6 điểm"`).
   - Validate thêm trước khi gửi: `mandatoryPois.length <= 6 * dayCount` và không chứa `lodging.poiId` (`excludeAccommodation={true}` vẫn bật trên picker địa điểm muốn ghé).
   - Nhãn ngân sách khi `dayCount >= 2`: `"Ngân sách dự kiến cho cả chuyến (VNĐ/người)"`.
5. **Tóm tắt, Gửi yêu cầu (`POST /api/v1/trips`), Idempotency & Xử lý lỗi:**
   - Cột phải hiển thị tóm tắt `{dayCount} ngày (dd/MM – dd/MM)`, nơi ở (nếu có), bán kính, phương tiện, số điểm muốn ghé.
   - Nút gửi: `"Tạo lịch trình {dayCount} ngày"` (khóa khi đang gửi hoặc đang trong đếm ngược `429 Retry-After`).
   - `attemptRef` lưu `{ mode: 'single' | 'trip', payloadFingerprint, idempotencyKey }`:
     - Khi lỗi `503` (hoặc `409 planning.generation_contended`, lỗi mạng): **giữ nguyên `attemptRef`** để bấm thử lại gửi **đúng `Idempotency-Key` đó**.
     - Khi sửa form làm đổi `payloadFingerprint`, hoặc nhận `409 planning.idempotency_key_payload_mismatch`: tạo key mới.
     - Khi nhận `201`: xóa `attemptRef` và điều hướng đến `ROUTES.itinerary(trip.days[0].itineraryId)`.
   - **Xử lý `422` ở chế độ nhiều ngày:**
     - **Không** gọi `previewSchedulingRequest`.
     - **Không** mở `InfeasibleScheduleDialog`.
     - Hiển thị `FeedbackAlert` tone `error` với thông điệp tiếng Việt theo §3.3 (nêu rõ **"Ngày {dayNo}"** khi có `dayNo`), sau đó focus `#scheduling-feedback`.
   - **Xử lý `429`:** hiển thị `FeedbackAlert` kèm đếm ngược theo `Retry-After` và khóa nút gửi cho đến khi hết thời gian chờ.
   - **Plan Draft (`planDraft.ts`):** lưu thêm các trường tùy chọn (`dayCount`, `tripTitle`, `lodging`, `tripDayHours`) tương thích ngược; khi cờ `isMultiDayTripsEnabled() === false`, luôn ép về `dayCount = 1`.

### 4.2. Màn xem chuyến nhiều ngày (`/itinerary/[id]` — `ViewSuggestedItineraryPage.tsx`)
Không thêm route mới; tái dùng toàn bộ màn chi tiết lịch hiện có:

1. **Tải thông tin chuyến & xử lý quyền thành viên nhóm:**
   - Khi `getItineraryById` trả `itinerary.tripId != null`, gọi `getTripById(itinerary.tripId)` với trạng thái rõ ràng: `'idle' | 'loading' | 'loaded' | 'hidden' | 'error'`.
   - Nếu `itinerary.tripId == null` (lịch 1 ngày): không gọi `getTripById`, không render UI chuyến, hành vi không đổi 100%.
   - **Khi `getTripById` trả `403` (`trip.access_denied`) hoặc `404` (`trip.not_found`)** (ví dụ thành viên nhóm du lịch chỉ có quyền xem một ngày, chưa có quyền đọc chuyến cho tới BE 4): chuyển sang `'hidden'` — **ẩn im lặng phần chuyến**, KHÔNG hiển thị banner lỗi hay nút "Thử tải lại", chỉ hiển thị lịch của ngày hiện tại bình thường.
   - Chỉ chuyển sang `'error'` và hiển thị banner cảnh báo nhẹ kèm nút **"Thử tải lại thông tin chuyến"** khi `getTripById` gặp lỗi tạm thời (`5xx` hoặc lỗi mạng).
2. **Thanh tổng quan chuyến & Tab Ngày 1…N (`TripNavigationHeader`):**
   - Đặt ngay phía trên Journey Header của ngày hiện tại (chỉ hiện khi `trip !== null`):
     - Tiêu đề chuyến (`trip.title || 'Chuyến đi ' + trip.dayCount + ' ngày'`), khoảng ngày (`dd/MM – dd/MM`), nơi ở (`trip.lodging.name` nếu có), ngân sách cả chuyến (`trip.budgetVnd` nếu có).
     - Dải tab cuộn ngang tốt trên mobile gồm `Ngày 1` … `Ngày N`. Mỗi tab là `<Link href={ROUTES.itinerary(day.itineraryId)}>` đánh dấu `aria-current="page"` cho ngày đang mở, hiển thị:
       - `Ngày {day.dayNo}` + ngày (`dd/MM`)
       - Trạng thái ngắn (`Bản nháp`, `Đang hoạt động`, `Hoàn tất`, `Đã hủy`)
       - Số điểm (`{day.stopCount} điểm`)
       - **Cảnh báo vượt giờ** (`Trễ {day.lateMinutes}p`, màu hổ phách + biểu tượng cảnh báo) khi `day.lateMinutes > 0`.
   - **Banner điểm chưa xếp được (`trip.unplacedPlaces`):**
     - Khi `trip.unplacedPlaces.length > 0`, hiển thị banner cảnh báo màu hổ phách (`role="status"`) liệt kê tên các địa điểm chưa xếp được vào chuyến kèm giải thích ngắn.
3. **Cảnh báo vượt giờ của ngày đang xem:**
   - Giữ nguyên `draft-overflow-banner` hiện có khi `itinerary.overflow.lateMinutes > 0` hoặc `unplacedPoiIds.length > 0`.
   - Nếu `isDraft` và `currentTripDay?.lateMinutes > 0` nhưng `itinerary.overflow` không có hoặc bằng 0, vẫn hiển thị cảnh báo vượt giờ theo `currentTripDay.lateMinutes`.
4. **Chấp nhận cả chuyến (`POST /api/v1/itineraries/{id}/accept`), khóa khi chờ thông tin chuyến & cảnh báo ngày khác vượt giờ:**
   - **Khóa nút chấp nhận khi chưa tải được thông tin chuyến:**
     - Nếu `itinerary.tripId != null` và `trip == null` (trạng thái `'loading'` hoặc `'error'`), khi `itinerary.canManage && itinerary.status === 'Draft'` vẫn hiển thị nút chấp nhận ở trạng thái **bị khóa (`disabled`)** với nhãn rõ ràng:
       - Đang tải (`'loading'`): `"Đang tải thông tin chuyến…"`
       - Lỗi tạm thời (`'error'`): `"Chờ tải thông tin chuyến"`
     - Mục đích: tuyệt đối không cho bấm chấp nhận khi chưa kiểm tra được cảnh báo vượt giờ của các ngày nháp khác trong chuyến.
   - **Khi đã có `trip !== null`** và ngày hiện tại chưa `Completed`/`Cancelled`:
     - Xác định `hasOtherDraftDays = Boolean(trip.days.some((d) => d.dayNo !== itinerary.dayNo && d.status === 'Draft'))`.
     - Hiện nút **"Chấp nhận cả chuyến"** nếu `itinerary.canManage && (itinerary.status === 'Draft' || hasOtherDraftDays)` (kèm phụ chú số phút trễ của ngày đang xem nếu `lateMinutes > 0`).
     - **Xác nhận khi có ngày nháp khác đang vượt giờ:**
       - Tìm `otherOvertimeDraftDays = trip.days.filter((d) => d.dayNo !== itinerary.dayNo && d.status === 'Draft' && d.lateMinutes > 0)`.
       - Nếu `otherOvertimeDraftDays.length > 0`: khi bấm **"Chấp nhận cả chuyến"**, **không gọi API ngay** mà mở `ConfirmationDialog` liệt kê rõ toàn bộ các ngày nháp đang vượt giờ (gồm cả ngày hiện tại nếu cũng `Draft` và `lateMinutes > 0`, VD: `Ngày 1: trễ 15 phút`, `Ngày 3: trễ 40 phút`), để khách chọn **"Quay lại"** hoặc **"Vẫn chấp nhận cả chuyến"**.
       - Nếu không có ngày nháp nào khác vượt giờ: gọi `acceptItinerary(itinerary.itineraryId)` trực tiếp.
     - Sau khi `acceptItinerary` thành công: **gọi lại `getTripById(trip.tripId)`** để cập nhật đồng bộ trạng thái tất cả các tab ngày!
5. **Khóa ngõ cụt trên ngày thuộc chuyến đã `Completed` / `Cancelled`:**
   - `isClosedTripDay = Boolean(itinerary.tripId) && (itinerary.status === 'Completed' || itinerary.status === 'Cancelled' || currentTripDay?.status === 'Completed' || currentTripDay?.status === 'Cancelled')`.
   - Khi `isClosedTripDay === true`:
     - Ẩn nút **"Tạo lại lịch trình"** và nút **"Chấp nhận cả chuyến"**.
     - Khóa chỉnh sửa điểm dừng (`canEditStops = false`: ẩn nút "Chỉnh sửa thứ tự", tắt thêm/thay/xóa điểm, tắt chỉnh thời gian dừng, ẩn gợi ý Fill).
     - Hiển thị banner trạng thái (`role="status"`): ngày đã hoàn tất / đã hủy nên chỉ ở chế độ xem.
   - Nếu thao tác ghi nào vẫn nhận `422 itinerary.invalid_state` từ BE: hiển thị thông báo tiếng Việt chung theo §3.3 và tải lại chi tiết lịch (cùng `getTripById` nếu thuộc chuyến).
6. **Đồng bộ sau chỉnh sửa / tạo lại / hoàn tác & lỗi trùng điểm:**
   - Sau khi `updateItineraryStops` hoặc `regenerateItinerary` thành công trên ngày thuộc chuyến: tải lại `getTripById` để tab ngày cập nhật `itineraryId` mới, `stopCount`, `lateMinutes`, `status`, và `unplacedPlaces`.
   - Khi bắt `TripPlaceUsedOnAnotherDayError`: hiển thị lỗi tiếng Việt nêu rõ tên điểm (nếu tra được từ `extraNames` hoặc danh sách hiện tại) và `Ngày ${dayNo}`.

### 4.3. Danh sách lịch trình (`/itineraries` — `MyItinerariesPage.tsx`)
- Gọi `listMyItineraries(page, PAGE_SIZE, { accessToken, sort, groupTrips: true })`.
- Lưu ý test hiện có của `MyItinerariesPage`: không dùng `.material-symbols-outlined` bên trong `<main>`.
- Phân biệt rõ 3 loại dòng trong `myItinerariesPresentation.ts`:
  1. **Dòng chuyến nhiều ngày đầy đủ** (`trip.tripId != null && (trip.dayCount ?? 0) > 1` và `validFrom`–`validTo` khác ngày nhau theo giờ Việt Nam, hoặc thiếu `validTo` khi `canManage === true`):
     - Hiện badge `{trip.dayCount} ngày`.
     - Hiển thị khoảng ngày (`dd/MM – dd/MM`, ví dụ `15/12 – 18/12`) thay cho khung giờ đơn và không hiển thị tổng số giờ kiểu `60g` (chỉ hiển thị `{dayCount} ngày · {stopCount} điểm dừng` + phương tiện nếu có).
  2. **Dòng một ngày thuộc chuyến (ví dụ thành viên nhóm chỉ mở được 1 ngày):** `trip.tripId != null && (trip.dayCount ?? 0) > 1 && trip.dayNo != null` và `validFrom`–`validTo` **cùng một ngày** theo giờ Việt Nam:
     - Hiện badge `Ngày {trip.dayNo}/{trip.dayCount}` (không gắn nhãn `{dayCount} ngày` gây hiểu nhầm).
     - Giữ hiển thị giờ trong ngày (`08:00 – 17:00`), thời lượng của ngày đó và `stopCount` của ngày đó như lịch 1 ngày.
  3. **Dòng lịch 1 ngày (`tripId == null`):** giữ nguyên 100% hiển thị và phân loại hiện tại.
- Bấm vào thẻ mở `ROUTES.itinerary(trip.itineraryId)`.
- Phân trang ("Xem thêm") chống trùng theo khóa an toàn: với dòng chuyến gộp đủ nhiều ngày dùng `trip:${trip.tripId}`, các dòng khác dùng `itinerary:${trip.itineraryId}`.
- Tìm kiếm hỗ trợ tìm theo tiêu đề, điểm dừng xem trước, `#itineraryId` và `#tripId`.

### 4.4. Thêm điểm từ trang chi tiết POI (`AddPoiToItinerary.tsx`)
- Giữ gọi `listMyItineraries` **không** bật `groupTrips` để khách chọn đúng ngày cần thêm.
- Với lịch thuộc chuyến (`tripId != null && dayNo != null && dayCount != null`), hiển thị nhãn rõ ràng trong dropdown: `${title} (Ngày ${dayNo}/${dayCount})`.
- Khi API trả `422 trip.place_used_on_another_day`, hiển thị thông báo tiếng Việt nêu rõ địa điểm đã nằm ở Ngày mấy (đáp ứng kịch bản UAT **F6**), không treo, không màn hình trắng.

### 4.5. Nhóm du lịch (`CreateGroupDialog.tsx`)
- Nhóm du lịch cho cả chuyến chờ BE 4 nên **không cho phép chọn lịch thuộc chuyến nhiều ngày** (`tripId != null`) khi tạo nhóm du lịch trong `src/features/traveler/groups/components/CreateGroupDialog.tsx`.
- Lọc danh sách lịch chọn được theo `row.canManage && row.tripId == null`. Lịch trình một ngày (`tripId == null`) giữ nguyên hành vi hiện tại.

### 4.6. Chia sẻ lịch trình (`ShareItineraryDialog.tsx` & `itinerarySharesApi.ts`)
- Chia sẻ vẫn hoạt động theo từng ngày (ngoài phạm vi chia sẻ cả chuyến).
- Mở rộng `ShareableItinerary` trong `src/features/traveler/groups/services/itinerarySharesApi.ts` với các trường tùy chọn `tripId?: number | null`, `dayNo?: number | null`, `dayCount?: number | null`.
- Trong `ShareItineraryDialog.tsx`, với lịch thuộc chuyến (`tripId != null && dayNo != null && dayCount != null`), hiển thị nhãn `${title} (Ngày ${dayNo}/${dayCount})` giống `AddPoiToItinerary`.

---

## 5. Các module & tệp tác động

- `.env.example`
- `src/features/scheduling/featureFlags.ts` (mới)
- `src/features/scheduling/types/schedulingTypes.ts`
- `src/features/scheduling/services/schedulingApi.ts`
- `src/features/scheduling/utils/planningPoiSelection.ts`
- `src/features/scheduling/utils/planDraft.ts`
- `src/features/scheduling/utils/myItinerariesPresentation.ts`
- `src/features/scheduling/components/PlacePickerDialog.tsx`
- `src/features/scheduling/components/CreateSchedulingRequestForm.tsx` & `CreateSchedulingRequestPage.tsx`
- `src/features/scheduling/components/TripNavigationHeader.tsx` (mới)
- `src/features/scheduling/components/ViewSuggestedItineraryPage.tsx`
- `src/features/scheduling/components/MyItinerariesPage.tsx`
- `src/features/public/pois/components/AddPoiToItinerary.tsx`
- `src/features/traveler/groups/components/CreateGroupDialog.tsx`
- `src/features/traveler/groups/services/itinerarySharesApi.ts`
- `src/features/traveler/groups/components/ShareItineraryDialog.tsx`
- Bộ test Vitest tương ứng (TDD viết trước cho từng task).

---

## 6. Tiêu chí nghiệm thu & Kiểm thử

1. **Cờ tắt (mặc định):** `/plan` không hiện tùy chọn nhiều ngày; toàn bộ test form 1 ngày hiện có vẫn pass không đổi.
2. **Cờ bật:** Tạo chuyến 2–4 ngày, kiểm tra giờ từng ngày (1–16h cùng ngày), chọn/bỏ nơi ở, chọn tối đa `6 × số ngày` điểm, tự cắt điểm về `6 × số ngày` cho mọi lần giảm số ngày; gửi đúng payload + `Idempotency-Key`; lỗi `503` thử lại giữ nguyên `Idempotency-Key`; lỗi `429` đếm ngược theo `Retry-After`; lỗi `422` nêu rõ `Ngày {dayNo}` và **không** gọi `preview` / **không** mở `InfeasibleScheduleDialog`.
3. **Màn chuyến (`/itinerary/[id]`):** Hiện tab `Ngày 1…N`, badge `Trễ X phút` trên ngày `lateMinutes > 0`, banner `unplacedPlaces`; với thành viên nhóm gặp `403` từ `GET /trips/{id}` thì ẩn im lặng phần chuyến, không hiện banner lỗi; khóa nút chấp nhận khi `tripId != null` mà chuyến đang tải hoặc lỗi 5xx/mạng; bấm chấp nhận cả chuyến hỏi xác nhận liệt kê ngày vượt giờ nếu có ngày nháp khác `lateMinutes > 0`, sau đó tải lại chuyến qua `GET /api/v1/trips/{tripId}`.
4. **Ngày `Completed` / `Cancelled`:** Không hiện nút Tạo lại/Chấp nhận và khóa chỉnh sửa; nếu gặp `422 itinerary.invalid_state` hiện thông báo tiếng Việt chung (`"Lịch trình này đã hoàn tất hoặc đã hủy nên không thể thay đổi."`) và tải lại.
5. **Lỗi trùng điểm (`422 trip.place_used_on_another_day`):** Cả trên `/itinerary/[id]` lẫn `AddPoiToItinerary` (`/pois/[id]`, kịch bản F6) đều hiện thông báo tiếng Việt nêu rõ điểm đang ở Ngày mấy, không treo, không trắng trang.
6. **Danh sách `/itineraries`:** Gọi `groupTrips=true`, mỗi chuyến hiển thị 1 dòng gọn gàng (`{dayCount} ngày`, khoảng ngày); dòng 1 ngày của thành viên nhóm hiển thị `Ngày {dayNo}/{dayCount}`; lịch 1 ngày giữ nguyên.
7. **Kiểm tra chất lượng bắt buộc:** `npm run lint`, `npm run typecheck`, `npm test`, `npm run build` đều xanh 100%, cùng kiểm tra responsive, loading, error và accessibility.
8. **Kiểm thử đọc dữ liệu thật (tùy chọn sau khi xong code):** Có thể kiểm tra read-only trên tài khoản UAT `tr05` (`tripId` 1, 2, 3) khi người dùng cung cấp mật khẩu (không ghi mật khẩu vào file nào).
