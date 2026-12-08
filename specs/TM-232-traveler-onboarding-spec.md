# TM-232 — Onboarding Traveler lần đầu trên Web

- Jira: [TM-232](https://tripmate-capstone.atlassian.net/browse/TM-232) — tạo ngày 08/12/2026.
- Base: `origin/develop` `d23ff5f7`. Branch: `feat/tm232-traveler-onboarding`.
- Trạng thái: **đã duyệt** 08/12/2026 (mục 5 chọn ẩn hẳn; người dùng cho phép code ngay sau plan ngắn).

## 1. Mục tiêu

Khi đăng nhập xong, Traveler được đưa về `/` (theo `signInDestination`). Trang này hiện là landing chung, nên chưa có gì giúp Traveler mới biết phải làm gì tiếp theo. Nếu Traveler chưa chọn sở thích thì mục gợi ý tour (UC-25) ở `/tours` báo MSG183.

TM-232 thêm một khối "Bắt đầu với TripMate" ở đầu trang `/`. Khối này chỉ hiện với Traveler đã đăng nhập và có thể ẩn đi.

## 2. Phạm vi

### Trong phạm vi

1. Component client mới `TravelerOnboardingPanel`, đặt trong `src/features/account/onboarding/`.
2. Gắn component vào `LandingPage`, ngay dưới hero và banner, phía trên khu Discovery.
3. Điều kiện hiển thị:
   - Chỉ hiện khi `useWebSession().status === 'authenticated'` và `context.role === 'Traveler'`.
   - Guest, đang `restoring` và các vai trò khác: không hiện gì, không tạo khoảng trống bố cục.
   - Không hiện nếu Traveler đã ẩn khối này (xem mục 5).
4. Nội dung là checklist 3 bước, toàn bộ bằng tiếng Việt:

   | # | Bước | Trạng thái xong | Hành động |
   | --- | --- | --- | --- |
   | 1 | Chọn sở thích du lịch | `interests.length > 0` từ `GET /traveler/preferences` | Link tới `/account/preferences` |
   | 2 | Xem tour gợi ý cho bạn | Không theo dõi (BE không có tín hiệu) | Link tới `/tours` |
   | 3 | Tải App để dùng vé QR và dẫn đường | Không theo dõi | Link `androidDownloadUrl`. Nếu URL là `null` thì ẩn bước này |

5. Lời mời nổi bật: khi bước 1 chưa xong, khối hiện câu dẫn "Chọn sở thích để TripMate gợi ý tour hợp với bạn" và nút chính "Chọn sở thích". Khi bước 1 đã xong, câu dẫn và nút chính này không hiện; bước 1 hiện dấu đã xong.
6. Trạng thái tải và lỗi của `GET /traveler/preferences`:
   - Đang tải: checklist hiện bình thường, bước 1 ở trạng thái trung tính (không đánh dấu xong hay chưa).
   - Lỗi (`failure`, `forbidden`, `sessionExpired`): vẫn hiện checklist, bước 1 trung tính, không hiện thông báo lỗi. Đây là khối gợi ý, không phải luồng chính.
7. Có test Vitest cho từng điều kiện hiển thị, cho trạng thái bước 1 và cho thao tác ẩn.

### Ngoài phạm vi

- Mobile, landing cho Guest, màn sau thanh toán, empty state (task riêng).
- Đổi API, contract BE hay route. Không tạo route mới.
- Đổi màn `/account/preferences` hoặc `TourRecommendationsSection`.
- Theo dõi việc hoàn thành bước 2 và bước 3.

## 3. Dữ liệu và API

- Dùng lại `getTravelPreferences()` trong `src/features/account/preferences/travelPreferencesApi.ts`. Không thêm hàm gọi API mới.
- Mỗi lần mount gọi API một lần, chỉ khi đúng điều kiện hiển thị và khối chưa bị ẩn.
- Tiêu chí "đã có sở thích" là `interests.length > 0`. Lấy theo kịch bản demo: MSG183 xuất hiện khi Traveler chưa có interest tags. Điều kiện chính xác phía BE: `NOT_VERIFIED`, vì chưa tìm thấy chỗ phát sinh MSG183 trong checkout BE.

## 4. Giao diện

- Giữ nhận diện hiện tại theo `DESIGN.md` và skill `tripmate-design-system`. Dùng token, màu và bo góc đang có trên landing, không thêm thư viện UI.
- Dạng thẻ ngang toàn chiều rộng nội dung (`max-w-7xl`), có tiêu đề "Bắt đầu với TripMate", các bước đánh số, và nút "Ẩn hướng dẫn".
- Accessibility: khối là `<section aria-labelledby>`; danh sách là `<ol>`; bước đã xong có nhãn đọc được ("đã xong"); nút ẩn có thể dùng bằng bàn phím.

## 5. Ẩn khối hướng dẫn — đã duyệt

- **Quyết định:** bấm "Ẩn hướng dẫn" sẽ lưu cờ trong `localStorage`, key `tripmate.travelerOnboarding.dismissed.<userId>`. Khối không hiện lại trên trình duyệt đó cho tài khoản đó.
- Jira TM-232 hiện ghi "không làm phiền lại ở cùng phiên", tức chỉ ẩn trong phiên. Đề xuất này mạnh hơn, vì Traveler cũ nếu thấy lại khối mỗi lần đăng nhập sẽ bị làm phiền.
- Cờ này chỉ là tuỳ chọn hiển thị: không chứa token hay dữ liệu cá nhân, không gửi lên server.

## 6. Tiêu chí nghiệm thu

1. Traveler chưa có sở thích: thấy khối, thấy lời mời và nút "Chọn sở thích", bấm vào thì tới `/account/preferences`.
2. Traveler đã có sở thích: thấy khối, bước 1 hiện đã xong, không có lời mời nổi bật.
3. Sau khi lưu sở thích rồi quay lại `/`: bước 1 hiện đã xong.
4. Bấm "Ẩn hướng dẫn": khối biến mất và không hiện lại khi tải lại trang.
5. Guest, Tour Operator, Staff, Administrator, Service Provider: không thấy khối và không phát sinh request `/traveler/preferences`.
6. `androidDownloadUrl` là `null`: không hiện bước 3.
7. Gate trước khi bàn giao: `npm test`, `npm run lint`, `npm run typecheck`, `npm run build` đều PASS.

## 7. File dự kiến chạm

- Thêm: `src/features/account/onboarding/TravelerOnboardingPanel.tsx`, `src/features/account/onboarding/__tests__/TravelerOnboardingPanel.test.tsx`.
- Sửa: `src/features/public/landing/LandingPage.tsx` (gắn component, truyền `androidDownloadUrl`).
