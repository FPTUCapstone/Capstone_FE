# UC-10 Chuyến nhiều ngày (2–4 ngày) — Kế hoạch triển khai Web (`Capstone_FE`)

**Mục tiêu:** Triển khai đầy đủ luồng chuyến nhiều ngày (2–4 ngày) trên Web theo đúng `specs/UC-10-multi-day-trips-web-spec.md` (đã duyệt 14/12/2026) và hợp đồng API `Capstone_BE/docs/UC-10-multi-day-trips-api-contract.md`, ẩn lối vào tạo chuyến mặc định sau cờ `NEXT_PUBLIC_MULTI_DAY_TRIPS_ENABLED=false` và giữ nguyên 100% hành vi lịch trình một ngày.

**Kiến trúc:**
- Không thêm route mới, không thêm thư viện, không thêm state toàn cục.
- Tái dùng `/plan` (sau cờ `NEXT_PUBLIC_MULTI_DAY_TRIPS_ENABLED`, tách component Nơi ở + giờ từng ngày và hook gửi/xử lý lỗi khỏi `CreateSchedulingRequestForm.tsx`), `/itineraries` (`groupTrips=true`), `/itinerary/[id]` (tự tải `GET /api/v1/trips/{tripId}` khi có `tripId`), `AddPoiToItinerary` trên `/pois/[id]`, `CreateGroupDialog` (chặn chọn lịch thuộc chuyến chờ BE 4), và `ShareItineraryDialog` (ghi nhãn `(Ngày k/N)`).
- Toàn bộ thông điệp lỗi tiếng Việt ánh xạ cố định theo `errorCode`; không dùng fake fallback khi API lỗi.

**Ngăn xếp kỹ thuật:** Next.js 16 App Router, React 19, TypeScript, Vitest + Testing Library, Tailwind CSS.

**Đặc tả:** `specs/UC-10-multi-day-trips-web-spec.md` (đã duyệt và bổ sung đầy đủ).

---

## Ràng buộc chung
- Trước Task 1, chạy đủ `npm test` trên worktree sạch để có baseline đầy đủ.
- Dùng npm, giữ nguyên `package-lock.json`. Cổng kiểm tra bắt buộc trước khi báo xong: `npm run lint`, `npm run typecheck`, `npm test`, `npm run build`.
- Thực thi theo **TDD (Red → Green → Refactor)** từng task một; commit riêng cho mỗi task theo Conventional Commits và **không thêm dòng ghi công AI** vào commit/PR.
- **Không push, không mở PR, không merge** khi chưa có xác nhận của người dùng.
- `Capstone_BE` chỉ để đọc; không sửa BE, không bật cờ `Trips__Enabled` trên Railway.
- Trong `<main>` của `MyItinerariesPage`, không dùng `.material-symbols-outlined` (có test kiểm tra sẵn).
- Lịch một ngày không được đổi hành vi; toàn bộ test hiện có phải tiếp tục xanh.

## Trọng tâm kiểm duyệt giữa các task
- Cờ `NEXT_PUBLIC_MULTI_DAY_TRIPS_ENABLED` mặc định `false`: ẩn hoàn toàn UI nhiều ngày trên `/plan`.
- Chế độ nhiều ngày gặp `422` **tuyệt đối không** gọi `previewSchedulingRequest` và **không** mở `InfeasibleScheduleDialog`.
- Giảm số ngày ở mọi mức (4→3, 4→2, 3→2, về 1) luôn cắt `mandatoryPois` về `6 × số ngày` (ưu tiên giữ điểm khám phá chính).
- Thành viên nhóm gặp `403` từ `GET /api/v1/trips/{tripId}`: ẩn im lặng phần chuyến, không hiện banner lỗi.
- `useTripOverview`: khi `reload()`, **giữ dữ liệu chuyến cũ** để thanh tab không biến mất, nhưng đánh dấu dữ liệu chưa mới (`isFresh = false` / `isReloading = true` hoặc `hasError = true`) để khóa nút chấp nhận cho tới khi tải xong dữ liệu mới (vì `lateMinutes` cũ có thể đã lệch). Nếu tải lại lỗi: vẫn giữ thanh tab, hiện nút thử lại và tiếp tục khóa nút chấp nhận.
- Điều kiện khóa nút chấp nhận trên `ViewSuggestedItineraryPage`: dựa trên `itinerary.tripId != null && !hasFreshTripData` (không dựa riêng vào tên trạng thái).
- Khi có ngày nháp khác `lateMinutes > 0`: hiện `ConfirmationDialog` liệt kê rõ các ngày vượt giờ trước khi gọi `acceptItinerary`; chấp nhận xong phải gọi lại `reload()`.
- Dòng danh sách của thành viên nhóm chỉ mở được 1 ngày (`validFrom`/`validTo` cùng ngày mà `dayCount > 1`): hiện `Ngày {dayNo}/{dayCount}`.
- `CreateGroupDialog`: không cho chọn lịch có `tripId != null` (nhóm cả chuyến chờ BE 4).
- `ShareItineraryDialog`: vẫn cho chia sẻ từng ngày, gắn nhãn `(Ngày k/N)`.
- Câu lỗi `itinerary.invalid_state`: `"Lịch trình này đã hoàn tất hoặc đã hủy nên không thể thay đổi."` (chung cho cả 1 ngày và nhiều ngày).

---

### Task 1: Cờ tính năng, DTO chuyến nhiều ngày & helper chọn điểm động

**Tệp tác động:**
- Sửa: `.env.example` (thêm `NEXT_PUBLIC_MULTI_DAY_TRIPS_ENABLED=false`)
- Tạo: `src/features/scheduling/featureFlags.ts`
- Sửa: `src/features/scheduling/types/schedulingTypes.ts`
- Sửa: `src/features/scheduling/utils/planningPoiSelection.ts`
- Test (tạo mới):
  - `src/features/scheduling/__tests__/featureFlags.test.ts`
  - `src/features/scheduling/__tests__/tripTypes.test.ts`
  - `src/features/scheduling/__tests__/planningPoiSelection.multiDay.test.ts`

**Giao diện sản xuất:**
- `isMultiDayTripsEnabled(value?: string): boolean` (`value === 'true'`).
- `TripDayHoursInput`, `CreateTripPayload`, `TripPlaceDto`, `TripDayDto`, `TripResponseDto`, `isValidTripResponseDto(data: unknown): data is TripResponseDto`.
- Mở rộng `ItineraryDetailDto` & `isValidItineraryDetailDto`: thêm `tripId?: number | null`, `dayNo?: number | null`, `dayCount?: number | null` (optional positive integer).
- `validateTripDayWindow(startTime: string, endTime: string)` (định dạng `HH:mm`, cùng ngày `end > start`, 60–960 phút) và `formatTripDateSpanFromStart(startDate: string, dayCount: number)` (format thuần chuỗi không lệch múi giờ).
- `planningPoiSelection.ts`: tham số hóa `maxMandatory = MAX_MANDATORY_POIS` cho `addSinglePoi`, `applyExplorationFavorites`, `appendMandatoryFavorites`, `maxFavoritesForExplorationOf`, `remainingSlotsOf`, và thêm `trimMandatoryPoisToLimit(state, limit)` (luôn ưu tiên giữ `explorationPoi.poi` nếu có trong danh sách).

**Các bước TDD:**
- [ ] **Bước 1 (Red):** Viết test cho cờ, `isValidTripResponseDto`, `isValidItineraryDetailDto`, `validateTripDayWindow`, `trimMandatoryPoisToLimit`.
- [ ] **Bước 2:** Chạy `npx vitest run src/features/scheduling/__tests__/featureFlags.test.ts src/features/scheduling/__tests__/tripTypes.test.ts src/features/scheduling/__tests__/planningPoiSelection.multiDay.test.ts` → FAIL.
- [ ] **Bước 3 (Green):** Triển khai `.env.example`, `featureFlags.ts`, `schedulingTypes.ts`, `planningPoiSelection.ts`.
- [ ] **Bước 4:** Chạy lại các test mới + test types hiện có → PASS.
- [ ] **Bước 5:** Commit `feat(scheduling): add multi-day trip flag, types, and dynamic POI cap (UC-10)`.

---

### Task 2: API client chuyến nhiều ngày & ánh xạ mã lỗi tiếng Việt

**Tệp tác động:**
- Sửa: `src/features/scheduling/services/schedulingApi.ts`
- Sửa: `src/features/scheduling/utils/itineraryPresentation.ts` (thêm `describePlaceUsedOnAnotherDay`)
- Test (tạo mới): `src/features/scheduling/__tests__/schedulingApi.trips.test.ts`

**Giao diện sản xuất:**
- Mở rộng `SchedulingApiError`: thêm `dayNo?: number`, `retryAfterSeconds?: number`.
- `TRIP_PLACE_USED_ON_ANOTHER_DAY_CODE`, `ITINERARY_INVALID_STATE_CODE`, `ITINERARY_INVALID_STATE_MESSAGE = 'Lịch trình này đã hoàn tất hoặc đã hủy nên không thể thay đổi.'`, `TripPlaceUsedOnAnotherDayError`.
- `describePlaceUsedOnAnotherDay(details, nameOf)`.
- `createTrip(payload, options)` → `POST /api/v1/trips`, ánh xạ đủ mã lỗi §3.3 (đọc `dayNo`, `Retry-After` header / `retryAfterSeconds`, chỉ ghép `vietnameseText` khi có tiếng Việt thật).
- `getTripById(tripId, options)` → `GET /api/v1/trips/{tripId}` (hỗ trợ `AbortSignal`, ánh xạ `401`, `403`, `404`, `5xx`).
- `listMyItineraries`: mở rộng `ItinerarySummaryDto` (`tripId?`, `dayNo?`, `dayCount?`) và `groupTrips?: boolean`.
- `mutateItinerary`: bắt `trip.place_used_on_another_day` và `itinerary.invalid_state`.

**Các bước TDD:**
- [ ] **Bước 1 (Red):** Viết đủ test trong `schedulingApi.trips.test.ts`.
- [ ] **Bước 2:** Chạy test → FAIL.
- [ ] **Bước 3 (Green):** Triển khai `schedulingApi.ts` và `itineraryPresentation.ts`.
- [ ] **Bước 4:** Chạy `schedulingApi.trips.test.ts`, `schedulingApi.test.ts`, `schedulingApi.review2.test.ts` → PASS.
- [ ] **Bước 5:** Commit `feat(scheduling): add multi-day trip API client and error mapping (UC-10)`.

---

### Task 3: Danh sách lịch trình gộp chuyến (`groupTrips=true`)

**Tệp tác động:**
- Sửa: `src/features/scheduling/utils/myItinerariesPresentation.ts`
- Sửa: `src/features/scheduling/components/MyItinerariesPage.tsx`
- Sửa test: `src/features/scheduling/__tests__/MyItinerariesPage.test.tsx`
- Test (tạo mới): `src/features/scheduling/__tests__/myItinerariesPresentation.multiDay.test.ts`

**Giao diện sản xuất:**
- `classifyTripRowKind(trip): 'full-multi-day' | 'single-day-of-trip' | 'single-day'`.
- `formatTripDateSpan(validFrom, validTo)` và `tripRowIdentityKey(trip)`.
- `MyItinerariesPage`: gọi `listMyItineraries(..., { groupTrips: true })`; render badge `{dayCount} ngày` + khoảng ngày (không `60g`) cho `'full-multi-day'`, badge `Ngày {dayNo}/{dayCount}` + giờ trong ngày cho `'single-day-of-trip'`, giữ 0 `.material-symbols-outlined` trong `<main>`.

**Các bước TDD:**
- [ ] **Bước 1 (Red):** Viết test trong `myItinerariesPresentation.multiDay.test.ts` và bổ sung `MyItinerariesPage.test.tsx`.
- [ ] **Bước 2:** Chạy test → FAIL.
- [ ] **Bước 3 (Green):** Cập nhật `myItinerariesPresentation.ts` và `MyItinerariesPage.tsx`.
- [ ] **Bước 4:** Chạy lại 2 file test → PASS.
- [ ] **Bước 5:** Commit `feat(scheduling): group multi-day trips on My Itineraries page (UC-10)`.

---

### Task 4: Thêm POI (F6), chặn tạo nhóm ngày lẻ & nhãn ngày khi chia sẻ lịch

**Tệp tác động:**
- Sửa: `src/features/public/pois/components/AddPoiToItinerary.tsx`
- Sửa: `src/features/traveler/groups/components/CreateGroupDialog.tsx`
- Sửa: `src/features/traveler/groups/services/itinerarySharesApi.ts`
- Sửa: `src/features/traveler/groups/components/ShareItineraryDialog.tsx`
- Sửa/tạo test:
  - `src/features/public/pois/components/AddPoiToItinerary.test.tsx`
  - `src/features/traveler/groups/__tests__/CreateGroupDialog.test.tsx`
  - `src/features/traveler/groups/__tests__/ShareItineraryDialog.multiDay.test.tsx` (tạo mới)

**Giao diện sản xuất:**
- `AddPoiToItinerary`: giữ không truyền `groupTrips`, gắn nhãn `${title} (Ngày ${dayNo}/${dayCount})`, hiển thị thông báo tiếng Việt khi nhận `TripPlaceUsedOnAnotherDayError`.
- `CreateGroupDialog`: lọc bỏ các lịch có `tripId != null` (`row.canManage && row.tripId == null`) trong chế độ Nhóm du lịch (lịch 1 ngày giữ nguyên).
- `itinerarySharesApi` & `ShareItineraryDialog`: nhận `tripId?`, `dayNo?`, `dayCount?` trên `ShareableItinerary`; vẫn cho chia sẻ từng ngày, gắn nhãn `${title} (Ngày ${dayNo}/${dayCount})`.

**Các bước TDD:**
- [ ] **Bước 1 (Red):** Viết test trước cho cả 3 màn (`AddPoiToItinerary.test.tsx`, `CreateGroupDialog.test.tsx`, `ShareItineraryDialog.multiDay.test.tsx`).
- [ ] **Bước 2:** Chạy 3 file test → FAIL.
- [ ] **Bước 3 (Green):** Cập nhật 4 tệp nguồn.
- [ ] **Bước 4:** Chạy lại 3 file test + `PoiDetailPage.test.tsx` → PASS.
- [ ] **Bước 5:** Commit `feat(scheduling): handle multi-day trip labels and group guard across POI, group, and share dialogs (UC-10)`.

---

### Task 5: Hook tải tổng quan chuyến (giữ tab khi `reload()`) & Thanh tab Ngày 1…N

**Tệp tác động:**
- Tạo: `src/features/scheduling/components/useTripOverview.ts`
- Tạo: `src/features/scheduling/components/TripNavigationHeader.tsx`
- Test (tạo mới):
  - `src/features/scheduling/__tests__/useTripOverview.test.tsx`
  - `src/features/scheduling/__tests__/TripNavigationHeader.test.tsx`

**Giao diện sản xuất:**
- `useTripOverview(tripId: number | null | undefined)`:
  - Trả `{ trip: TripResponseDto | null; hasFreshTripData: boolean; isLoading: boolean; isHidden: boolean; hasError: boolean; reload: () => void }`.
  - Khi `tripId == null`: `trip = null`, `hasFreshTripData = false`, không gọi API.
  - Khi đổi sang `tripId` mới: reset `trip = null`, `hasFreshTripData = false`, `isLoading = true`.
  - Khi `reload()` trên cùng `tripId`: **giữ nguyên `trip` cũ** để thanh tab không biến mất, nhưng đặt `hasFreshTripData = false`, `isLoading = true`, `hasError = false` cho tới khi tải xong.
  - Khi `getTripById` thành công: cập nhật `trip`, `hasFreshTripData = true`, `isLoading = false`, `hasError = false`.
  - Khi gặp `403` hoặc `404`: `trip = null`, `isHidden = true`, `hasFreshTripData = false`, `hasError = false` (ẩn im lặng).
  - Khi gặp `5xx` hoặc lỗi mạng: **giữ nguyên `trip` cũ (nếu có)** để thanh tab không biến mất, đặt `hasError = true`, `hasFreshTripData = false`, `isLoading = false` (để UI hiện nút thử lại và tiếp tục khóa nút chấp nhận!).
- `TripNavigationHeader({ trip, currentItineraryId, currentDayNo })`:
  - Tiêu đề chuyến, khoảng ngày, nơi ở, ngân sách chuyến, dải tab `<Link>` `Ngày 1…N` (`aria-current="page"`, trạng thái, số điểm, badge `Trễ {lateMinutes}p`), và banner `unplacedPlaces`.

**Các bước TDD:**
- [ ] **Bước 1 (Red):** Viết test cho `useTripOverview` (gồm cả kịch bản `reload()` giữ `trip` cũ nhưng `hasFreshTripData = false`, `reload()` thất bại vẫn giữ `trip` cũ + `hasError = true` + `hasFreshTripData = false`, `403`/`404` trả `isHidden = true`, abort khi unmount/đổi `tripId`) và `TripNavigationHeader`.
- [ ] **Bước 2:** Chạy test → FAIL.
- [ ] **Bước 3 (Green):** Triển khai `useTripOverview.ts` và `TripNavigationHeader.tsx`.
- [ ] **Bước 4:** Chạy lại 2 file test → PASS.
- [ ] **Bước 5:** Commit `feat(scheduling): add trip overview hook with stale-safe reload and day tabs header (UC-10)`.

---

### Task 6: Tích hợp màn xem chuyến vào `ViewSuggestedItineraryPage.tsx`

**Tệp tác động:**
- Sửa: `src/features/scheduling/components/ViewSuggestedItineraryPage.tsx`
- Test (tạo mới): `src/features/scheduling/__tests__/ViewSuggestedItineraryPage.multiDay.test.tsx`

**Hành vi cần triển khai:**
1. Gắn `useTripOverview(itinerary?.tripId ?? null)`:
   - Khi `trip !== null`: render `<TripNavigationHeader />` (ngay cả khi đang `reload()` hoặc tải lại lỗi, thanh tab không bị nháy mất!).
   - Khi `hasError`: render banner nhẹ có nút `"Thử tải lại thông tin chuyến"`.
   - Khi `isHidden`: không render phần chuyến, không banner lỗi.
2. Điều kiện khóa nút chấp nhận (dựa trên `itinerary.tripId != null && !hasFreshTripData`):
   - `waitingForFreshTrip = Boolean(itinerary.tripId) && !isHidden && !hasFreshTripData`.
   - Khi `waitingForFreshTrip` (kể cả lúc mới vào đang tải, lúc đang `reload()`, hoặc lúc tải/tải lại gặp lỗi `5xx`/mạng) và nút chấp nhận đang hiện (`canManage && !isClosedTripDay && (status === 'Draft' || hasOtherDraftDays)`): **khóa nút (`disabled`)** với nhãn `"Đang tải thông tin chuyến…"` (khi `isLoading`) hoặc `"Chờ tải thông tin chuyến"` (khi `hasError`).
   - Khi `hasFreshTripData && trip !== null` và `!isClosedTripDay`: hiện `"Chấp nhận cả chuyến"` (kèm phụ chú trễ của ngày hiện tại nếu `lateMinutes > 0`) khi `canManage && (status === 'Draft' || hasOtherDraftDays)`.
   - Nếu `otherOvertimeDraftDays.length > 0`: mở `ConfirmationDialog` liệt kê toàn bộ các ngày nháp đang vượt giờ (gồm cả ngày hiện tại nếu cũng vượt giờ) trước khi gọi `acceptItinerary`.
   - Sau khi `acceptItinerary` thành công trên ngày thuộc chuyến: gọi `reloadTrip()`.
3. Khóa ngày `Completed` / `Cancelled` thuộc chuyến (`isClosedTripDay`): ẩn Tạo lại & Chấp nhận, khóa `canEditStops = false`, hiện banner trạng thái chỉ xem.
4. Sau `updateItineraryStops` / `regenerateItinerary` thành công trên ngày thuộc chuyến: gọi `reloadTrip()`.
5. Bắt `TripPlaceUsedOnAnotherDayError` và `ITINERARY_INVALID_STATE_CODE` (câu tiếng Việt chung + tải lại chi tiết và `reloadTrip()`).
6. Lịch 1 ngày (`tripId == null`): không gọi `getTripById`, giữ nguyên 100% hành vi.

**Các bước TDD:**
- [ ] **Bước 1 (Red):** Viết test trong `ViewSuggestedItineraryPage.multiDay.test.tsx` (bao gồm cả case `reload()` giữ thanh tab nhưng khóa nút chấp nhận khi đang tải lại và khi tải lại gặp lỗi 500!).
- [ ] **Bước 2:** Chạy test → FAIL.
- [ ] **Bước 3 (Green):** Cập nhật `ViewSuggestedItineraryPage.tsx`.
- [ ] **Bước 4:** Chạy toàn bộ `ViewSuggestedItineraryPage*.test.tsx` → PASS.
- [ ] **Bước 5:** Commit `feat(scheduling): integrate multi-day trip tabs, safe accept gating, and state guards (UC-10)`.

---

### Task 7: Hỗ trợ chọn Nơi ở & giới hạn điểm động trên `PlacePickerDialog` và `planDraft`

**Tệp tác động:**
- Sửa: `src/features/scheduling/components/PlacePickerDialog.tsx`
- Sửa: `src/features/scheduling/utils/planDraft.ts`
- Sửa test:
  - `src/features/scheduling/__tests__/PlacePickerDialog.test.tsx`
  - `src/features/scheduling/__tests__/planDraft.test.tsx`

**Giao diện sản xuất:**
- `PlacePickerDialog`: thêm `staysOnly?: boolean`, `stayActionLabel?: string`, `staySubtitle?: string`; bỏ chuỗi hardcode `'Tối đa 6 điểm'`, dùng giới hạn động.
- `PlanDraft`: thêm trường tùy chọn `dayCount?`, `tripTitle?`, `lodging?`, `tripDayHours?` (tương thích ngược).

**Các bước TDD:**
- [ ] **Bước 1 (Red):** Bổ sung test vào `PlacePickerDialog.test.tsx` và `planDraft.test.tsx`.
- [ ] **Bước 2:** Chạy test → FAIL.
- [ ] **Bước 3 (Green):** Cập nhật `PlacePickerDialog.tsx` và `planDraft.ts`.
- [ ] **Bước 4:** Chạy lại 2 file test → PASS.
- [ ] **Bước 5:** Commit `feat(scheduling): support stays-only lodging picker and multi-day plan draft (UC-10)`.

---

### Task 8a: Giao diện & validate chuyến nhiều ngày (tách component riêng)

**Tệp tác động:**
- Tạo: `src/features/scheduling/components/TripLodgingField.tsx` (ô Nơi ở không bắt buộc, nút Đổi/Bỏ chọn, ghi chú tuyến di chuyển theo nơi ở)
- Tạo: `src/features/scheduling/components/TripDayHoursEditor.tsx` (dải ngày `dd/MM – dd/MM`, danh sách `Ngày 1…N` với `Giờ bắt đầu`/`Giờ kết thúc`, thời lượng từng ngày, lỗi từng ngày, nút `"Áp dụng giờ Ngày 1 cho tất cả các ngày"`)
- Sửa: `src/features/scheduling/components/CreateSchedulingRequestForm.tsx` (chỉ ghép nối UI sau cờ `isMultiDayTripsEnabled()`, bộ chọn 1–4 ngày, cắt điểm `trimMandatoryPoisToLimit` cho mọi lần giảm, ô tên chuyến, gắn `TripLodgingField` & `TripDayHoursEditor`, validate chế độ nhiều ngày)
- Test (tạo mới):
  - `src/features/scheduling/__tests__/TripLodgingField.test.tsx`
  - `src/features/scheduling/__tests__/TripDayHoursEditor.test.tsx`
  - `src/features/scheduling/__tests__/CreateSchedulingRequestForm.multiDay.test.tsx` (phần UI, cờ tắt/bật, giảm số ngày cắt điểm, validate giờ từng ngày)

**Các bước TDD:**
- [ ] **Bước 1 (Red):** Viết test cho `TripLodgingField`, `TripDayHoursEditor`, và phần UI + validate của `CreateSchedulingRequestForm.multiDay.test.tsx`.
- [ ] **Bước 2:** Chạy test → FAIL.
- [ ] **Bước 3 (Green):** Tạo `TripLodgingField.tsx`, `TripDayHoursEditor.tsx`, và tích hợp phần UI + validate vào `CreateSchedulingRequestForm.tsx`.
- [ ] **Bước 4:** Chạy lại các test mới + `CreateSchedulingRequestForm.test.tsx` → PASS.
- [ ] **Bước 5:** Commit `feat(scheduling): add multi-day trip form UI, subcomponents, and validation (UC-10)`.

---

### Task 8b: Hook gửi yêu cầu tạo chuyến & xử lý lỗi (Idempotency, 422, 429, 503)

**Tệp tác động:**
- Tạo: `src/features/scheduling/components/useMultiDayTripSubmit.ts` (hook riêng quản lý `attemptRef` giữ `Idempotency-Key` qua lỗi `503`/`409 contended`/mạng, sinh key mới khi đổi payload hoặc `409 mismatch`, đếm ngược `429 Retry-After`, xử lý `422` nêu rõ `Ngày {dayNo}` không gọi `preview`/không mở `InfeasibleScheduleDialog`, gọi `createTrip` và `onSuccessTrip`)
- Sửa: `src/features/scheduling/components/CreateSchedulingRequestForm.tsx` (kết nối `useMultiDayTripSubmit`)
- Sửa: `src/features/scheduling/components/CreateSchedulingRequestPage.tsx` (truyền `onSuccessTrip={(trip) => router.push(ROUTES.itinerary(trip.days[0].itineraryId))}`)
- Test:
  - Tạo: `src/features/scheduling/__tests__/useMultiDayTripSubmit.test.tsx`
  - Mở rộng: `src/features/scheduling/__tests__/CreateSchedulingRequestForm.multiDay.test.tsx` (luồng submit 201, retry 503 giữ key, 422 kèm `dayNo` không gọi preview/không mở dialog, 429 đếm ngược, 1 ngày vẫn dùng `createSchedulingRequest`)

**Các bước TDD:**
- [ ] **Bước 1 (Red):** Viết test cho `useMultiDayTripSubmit` và mở rộng `CreateSchedulingRequestForm.multiDay.test.tsx` cho toàn bộ kịch bản submit & lỗi.
- [ ] **Bước 2:** Chạy test → FAIL.
- [ ] **Bước 3 (Green):** Tạo `useMultiDayTripSubmit.ts` và nối vào `CreateSchedulingRequestForm.tsx` + `CreateSchedulingRequestPage.tsx`.
- [ ] **Bước 4:** Chạy lại tất cả test form (`useMultiDayTripSubmit.test.tsx`, `CreateSchedulingRequestForm.multiDay.test.tsx`, `CreateSchedulingRequestForm.test.tsx`, `CreateSchedulingRequestPage.test.tsx`) → PASS.
- [ ] **Bước 5:** Commit `feat(scheduling): wire multi-day trip submission hook with idempotency and error handling (UC-10)`.

---

### Task 9: Kiểm tra toàn diện, chạy thử `npm run dev` & viết kịch bản UAT Web

- [ ] **Bước 1:** Chạy đủ 4 lệnh kiểm tra bắt buộc trong worktree `D:\Capstone_Project_Production\_wt\Capstone_FE_uc10_multiday`:
  - `npm run lint`
  - `npm run typecheck`
  - `npm test`
  - `npm run build`
- [ ] **Bước 2:** Chạy `npm run dev` kiểm tra trực quan giao diện thật ở cả 2 trạng thái cờ:
  - Cờ tắt mặc định (`NEXT_PUBLIC_MULTI_DAY_TRIPS_ENABLED=false` / không đặt): kiểm tra `/plan` không lộ lối vào tạo nhiều ngày, `/itineraries`, `/itinerary/[id]`.
  - Cờ bật (`NEXT_PUBLIC_MULTI_DAY_TRIPS_ENABLED=true`): kiểm tra `/plan` hiển thị bộ chọn 1–4 ngày, ô Nơi ở, giờ từng ngày, responsive mobile/desktop.
- [ ] **Bước 3:** Viết kịch bản UAT Web trước khi đề nghị mở PR (`docs/UC-10-multi-day-trips-web-uat.md` hoặc theo vị trí phù hợp, commit riêng), bao phủ cả trạng thái cờ tắt trên production lẫn trạng thái bật cờ, F1–F6, nhóm du lịch, chia sẻ lịch, và chấp nhận cả chuyến.
- [ ] **Bước 4:** Kiểm tra `git status` và `git log --oneline origin/develop..HEAD` (sạch, không có file thừa/secret/`.env`, không có dòng ghi công AI).
- [ ] **Bước 5:** Báo cáo đầy đủ kết quả từng màn hình, từng lệnh kiểm tra, phần chưa kiểm được trên BE thật và vì sao; dừng chờ người dùng quyết định giữ nhánh / push / mở PR / merge.
