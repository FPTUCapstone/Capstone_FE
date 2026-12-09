# TM-245 — Web: Guest đăng ký mới khi đặt tour được quay lại đúng trang sau xác minh email

- Jira: [TM-245](https://tripmate-capstone.atlassian.net/browse/TM-245)
- Actor / nền tảng: Guest → Traveler / Web
- Use case: UC-01 Register Traveler, UC-04 Sign In, UC-27 Book Tour (BR-54)
- Phiên bản Mobile: TM-241 (Mobile #158)
- Trạng thái: người dùng cho phép làm tuần tự theo đề xuất ngày 09/12/2026

## Hiện trạng (develop @ `870ea9c2`)

Đạt:
- `TourBookingPage` đưa Guest tới `/sign-in?returnUrl=/tours/{id}/book…`.
- Sau khi đăng nhập, `resolveSafeReturnPath` đưa người dùng về đúng trang. Hàm này đã chặn URL ngoài, trang auth và trang không đúng vai trò.

Lỗi: chuỗi đăng ký làm mất `returnUrl`.
- Link "Tạo tài khoản" ở `PublicSignInForm` trỏ thẳng `/register`.
- `TravelerRegistrationForm` đẩy sang `/verify-account?email=…`, còn link trong email xác minh là `/verify-email`.
- `VerifyEmailHandler` và `VerifyAccountForm` đều trỏ `/sign-in` không kèm tham số.
- Kết quả: Traveler mới đăng nhập xong bị đưa về trang chủ.

## Phạm vi

- `src/features/auth/routing/returnUrl.ts`:
  - `sanitizeReturnUrl` chỉ nhận đường dẫn nội bộ: bắt đầu bằng `/`, không bắt đầu bằng `//`, không có `\`, không có ký tự điều khiển.
  - `withReturnUrl(path, returnUrl)` ghép `returnUrl` vào `path`, tự dùng `?` hoặc `&` cho đúng.
- `verificationFlow.ts`: thêm `resolveVerificationReturnUrl({ returnUrl, continueUrl })`. Hàm đọc `returnUrl` trực tiếp, hoặc từ `continueUrl` của Firebase trỏ về `/verify-email`, giống cách `resolveVerificationFlow` đang làm.
- Chuyển tiếp `returnUrl` qua:
  - `/sign-in` (đọc `returnUrl` hoặc `returnTo` ở route) → link "Tạo tài khoản".
  - `/register` → `TravelerRegistrationForm`: URL tiếp tục trong email (`/verify-email?returnUrl=…`), trang `/verify-account?…&returnUrl=…` và link "Đăng nhập".
  - `/verify-account` → link gửi lại email và link "Đến trang đăng nhập".
  - `/verify-email` → các link "Đăng nhập" và "Quay lại đăng ký".
- Trang đăng nhập vẫn quyết định cuối cùng bằng `resolveSafeReturnPath`.
- Không có `returnUrl` thì giữ nguyên hành vi cũ. Không đổi API.
- `/sign-in` và `/register` chuyển sang đọc `searchParams` ở server route, nên render động.

## Ngoài phạm vi

- Đăng ký bằng Google: tài khoản được đăng nhập ngay, không đi qua bước xác minh.
- Luồng Operator.
- Mobile (đã làm ở TM-241).

## Tiêu chí nghiệm thu

- Test:
  - `sanitizeReturnUrl` và `withReturnUrl`.
  - `resolveVerificationReturnUrl`: đọc trực tiếp, đọc qua `continueUrl`, bỏ qua `continueUrl` của trang khác và giá trị không an toàn.
  - Link "Tạo tài khoản" có và không có `returnUrl`.
  - Đăng ký → `/verify-account` có `returnUrl`; URL trong email có `returnUrl`; link "Đăng nhập" có `returnUrl`; không có `returnUrl` thì URL giữ nguyên.
  - Xác minh email → "Đến trang đăng nhập" có `returnUrl`.
  - `VerifyAccountForm`: link đăng nhập có `returnUrl`.
- `npm test`, `npm run lint`, `npm run typecheck`, `npm run build` PASS.
