# TM-231 Web — Service Provider and Staff screens for prepaid service bookings (spec)

Status: **DRAFT, waiting for developer approval** (10/12/2026). No code has been written.
Repo: `Capstone_FE` (Next.js). Backend: `Capstone_BE` `develop` (slices A–C merged) and PR #305 (slices D, E, retired deposit), contract in `Capstone_BE/specs/TM-231-spec.md` §7, §8, §12 and §12.6.

## 1. Why

TM-231 changes how a hotel, restaurant or vehicle booking is paid: the provider accepts first, the traveler then pays online into the provider's own payOS channel, and cancellation, refund and offers are handled on the same booking. The backend is done and tested; no Web screen can use it yet. The Service Provider workspace already has the booking list/detail (UC-78/79/80, screens 103/104), a services manager and a stay-inquiry screen, but none of them knows about payment, cancellation, refunds or offers.

## 2. Platform ownership (WEB_SCOPE_MATRIX)

| Use case | Platform | This spec |
|---|---|---|
| UC-78 View Service Booking Requests, UC-79 Respond, UC-80 Record Outcome | `WEB_ONLY`, Service Provider workspace | **In scope**: extend screens 103 and 104 |
| UC-30 View Commercial Service, UC-31 Book Commercial Service | `MOBILE_ONLY` | **Out of scope** (Traveler is built in `Capstone_Mobile`, next) |
| UC-81 Generate statement | `NON_SCREEN` | No screen |
| `/admin/operator-payment-channels` | Administrator only, Staff denied (matrix, direct-payment change) | Reused for Service Provider channels, unchanged access |

Screens below that are **not** in the SRS (payment channel for providers, payment policy, offers, Staff refund list) are product additions requested for TM-231 (decision 08/12/2026, handoff TM-231). They are kept (project rule: extra scope is kept, review focuses on flow gaps).

## 3. Screens and behavior

All user-facing text is Vietnamese. Money is VND with dot thousands. Times are shown in Vietnam time.

### S1. Provider payment channel — `/provider/payment-settings`
- A Service Provider connects their own payOS channel: Client ID, API Key, Checksum Key, verify, status. Same fields, validation, masking, statuses (`NotConnected`, `PendingVerification`, `Ready`, `Disabled`, `ConnectionError`) and allowed actions as the existing Tour Operator screen (`PaymentSettingsScreen`), which is reused with an actor of `provider`.
- Proxy: `/api/provider/payment-channel` (GET, PUT) and `/api/provider/payment-channel/verify` (POST) → `GET|PUT /api/v1/provider/payment-channel`, `POST /api/v1/provider/payment-channel/verify` (same body and response as the operator routes).
- Nav: new item "Thanh toán" in the provider sidebar (`ProviderSidebar`).
- After `PendingVerification`, an Administrator approves it in the existing admin screen. No change to that screen's access.

### S2. Payment policy per service — services manager
- In the service editor (`ProviderServicesManager`), a "Thanh toán" panel with two options: **Thanh toán tại chỗ** (`PayAtVenue`) and **Thanh toán trước toàn bộ** (`Full`). There is no percentage deposit (retired, BE spec §12.6).
- `Full` is disabled with an explanation and a link to S1 while `onlinePaymentAvailable` is false (channel not `Ready`).
- Proxy: `/api/provider/commercial-services/{serviceId}/payment-policy` (GET, PUT) → `GET|PUT /api/v1/provider/commercial-services/{id}/payment-policy`. GET returns `{ serviceId, paymentPolicy, depositPercent, channelStatus, onlinePaymentAvailable }`. PUT body `{ paymentPolicy }`.
- Errors: 409 `ServiceBooking.ChannelNotReady` ("Kết nối và được duyệt kênh thanh toán trước khi bật thanh toán trước"), 400 invalid.
- A service still showing `depositPercent` (old data) is displayed read-only as "Đặt cọc (đã ngừng)" and can only be switched to one of the two options.

### S3. Booking list — screen 103 (`ServiceBookingRequestsView`)
- Status filter and badges add `AwaitingPayment` ("Chờ thanh toán") and `PaymentExpired` ("Hết hạn thanh toán"); `Cancelled` shows who cancelled when known from the detail.
- Existing filters, paging and behavior are unchanged.

### S4. Booking detail — screen 104 (`BookingDecisionOutcomeView`)
Detail fields added to the parsed model: `paymentPolicy`, `amountDueOnline`, `amountPaid`, `paymentStatus` (`Unpaid`/`Paid`/`DepositPaid`), `paymentDeadlineUtc`, `cancelledBy`, `cancellationReason`, `cancelledAtUtc`, `refundStatus` (`None`/`Pending`/`Completed`), `refundAmount`, `refundReference`.
- **Payment panel** (prepaid only): policy, amount due online, amount paid, status, deadline.
- **Timeline** gains "Chờ thanh toán" between the provider decision and delivery for prepaid bookings.
- **Accept** (existing action): for a prepaid booking the confirmation text says the traveler must pay before the deadline. New errors: 422 `ServiceBooking.PaymentWindowTooShort`, 409 `ServiceBooking.ChannelNotReady`.
- **Cancel** (new, `AwaitingPayment` or `Confirmed` with no outcome): dialog with a required reason (1–1000 characters, counter, trimmed). A paid booking says the full amount must be refunded. `POST /api/provider/service-booking-requests/{id}/cancel` → `POST /api/v1/provider/service-booking-requests/{id}/cancel`, body `{ reason, rowVersion }`, `Idempotency-Key` (same retry-key behavior as decision/outcome).
- **Refund** (new): when `refundStatus = Pending` a panel shows the amount owed, the reason (cancellation, late or duplicate payment) and a form for the bank transfer reference (1–100 characters). `POST .../{id}/refund-confirmation`, body `{ reference, rowVersion }`. When `Completed` it shows reference and time. Repeating the same reference succeeds; 409 `ServiceBooking.RefundNotPending` explains that it is settled or has another reference.
- **Outcome** (existing): for a prepaid booking "Hoàn thành" sends no amount ("tính theo giá đã đặt", amount input hidden) and "Khách không đến" is unchanged. Pay-at-venue keeps the amount input.
- `ServiceProviderRequest.VersionConflict` (409) shows "Yêu cầu đã thay đổi, vui lòng tải lại" and reloads.

### S5. Offers on stay inquiries — `ProviderStays` (`InquiryReply`)
- On a `Sent` or `Replied` inquiry the hotel can send an offer: choose one of its available hotel services, rooms (1..capacity), total price (whole VND > 0), note (≤1000 characters). The arrival and departure dates come from the inquiry and are shown read-only with 14:00 / 12:00.
- A current offer card shows status (`Open`, `Accepted`, `Expired`, `Withdrawn`), expiry (24 h), amount due online and a "Rút báo giá" action while `Open`. A new offer replaces the open one (the UI says so).
- Proxy: extend `/api/provider/stays/[...segments]` for `POST inquiries/{id}/offers` and `POST offers/{offerId}/withdraw` → `POST /api/v1/provider/stay-inquiries/{id}/offers` (body `{ serviceId, quantity, totalPrice, note }`) and `POST /api/v1/provider/service-offers/{offerId}/withdraw`. The inquiry detail/list already carries `offer`.
- Errors: 409 `ServiceOffer.ServiceMismatch`, `ServiceBooking.ChannelNotReady`, `Stay.Conflict` (declined inquiry or arrival passed); 422 `ServiceBooking.AmountTooSmall`; 400 invalid input.
- The existing reply and decline actions stay; after an offer the inquiry is `Replied`.

### S6. Staff pending refunds — admin console
- Read-only table "Hoàn tiền dịch vụ chờ xử lý": service request code, service, provider, status, cancelled by, amount paid, refund amount, pending since, days pending; filter "chờ từ N ngày" (default none; quick choices 3 and 7), paging. No traveler contact data and no write action (the provider pays and confirms).
- Route `/admin/service-bookings/refunds`; proxy `/api/admin/service-bookings/refunds` → `GET /api/v1/admin/service-bookings/refunds?olderThanDays&pageNumber&pageSize`. The backend allows **Staff only**; the page denies other roles in the same way as other Staff-only admin pages.

## 4. Contract notes (backend, verified in PR #305)
- Detail DTO is `ProviderRequestDetail` (fields above). The list item (`ProviderRequestSummary`) has status only, no payment fields.
- Write endpoints take `Idempotency-Key`; row version is the base64 string already used by decision/outcome.
- Error shape is ProblemDetails with `errorCode`; the existing `workflowRequest` / `WorkflowError` handling is extended with a map of the codes below.

| `errorCode` | HTTP | Message (vi) |
|---|---|---|
| `ServiceBooking.ChannelNotReady` | 409 | Kênh thanh toán chưa sẵn sàng. Kết nối và chờ duyệt kênh trước. |
| `ServiceBooking.PaymentWindowTooShort` | 422 | Khách còn dưới 30 phút để thanh toán, không thể chấp nhận lúc này. |
| `ServiceBooking.RefundNotPending` | 409 | Không có khoản hoàn đang chờ hoặc đã xác nhận bằng mã khác. |
| `ServiceBooking.AmountTooSmall` | 422 | Số tiền thanh toán trực tuyến tối thiểu là 2.000 VND. |
| `ServiceOffer.ServiceMismatch` | 409 | Dịch vụ phải là phòng đang mở bán của đúng cơ sở. |
| `ServiceOffer.NotOpen`, `ServiceOffer.Expired` | 409 | Báo giá không còn hiệu lực. |
| `ServiceProviderRequest.VersionConflict` | 409 | Yêu cầu đã thay đổi, vui lòng tải lại. |
| `ServiceProviderRequest.InvalidState` | 409 | Yêu cầu không còn ở trạng thái cho phép thao tác này. |

## 5. Tests (Vitest, behavior only)
- Services/parsers: new statuses and fields accepted, unknown status still rejected, malformed money/dates rejected.
- Proxies: allowed methods and paths only, `Idempotency-Key` forwarded, role checks, no secret echoed.
- S1: provider channel screen saves, verifies, shows status and masks secrets (reuse of operator screen tests with the provider actor).
- S2: `Full` disabled until the channel is `Ready`; PUT payload has no percentage; 409 message.
- S4: payment panel only for prepaid; cancel dialog requires a reason 1–1000; refund form requires a reference 1–100 and handles `RefundNotPending`; outcome hides the amount for prepaid and keeps it for pay-at-venue; version conflict reloads.
- S5: offer form validation (whole price, rooms ≤ capacity, note length), withdraw, replace message, error mapping.
- S6: table, filter, empty state, Staff-only access denial.
- Existing suites stay green: `W103BookingRequests`, `W104BookingDecisionOutcome`, provider services, stays, payment settings.

## 6. Acceptance
1. A Service Provider connects a payOS channel, sees it `Ready` after Administrator approval, and sets a service to `Full`.
2. A prepaid request shows `AwaitingPayment` with the amount and deadline after accept; the provider can cancel it with a reason.
3. After the traveler pays (Mobile or Mock), the detail shows `Paid` and the amount; cancelling creates a pending refund; confirming the transfer reference completes it.
4. A prepaid outcome is recorded without typing an amount.
5. A hotel answers an inquiry with an offer and can withdraw it; an accepted offer shows its booking.
6. Staff see the pending refunds list; other roles are denied.
7. `npm test`, `npm run lint`, `npm run typecheck`, `npm run build` pass; changed screens checked for keyboard use and a narrow viewport.

## 7. Out of scope
Traveler screens (Mobile spec next), Traveler Web pages for service requests/stays (see decision D-1), changing channel approval access, automatic refunds, Report 3 and `Capstone_Docs`.

## 8. Decisions needed from the developer
- **D-1 Traveler Web.** `TravelerServiceRequestsPage` and `TravelerStays` exist on Web although UC-30/31 are `MOBILE_ONLY`. Proposal: keep them working with the new statuses (labels for `AwaitingPayment`, `PaymentExpired`, refund info) but add **no** payment, cancel-with-refund or offer-accept UI on Web; the Traveler flow lives in Mobile. Say if you want the Traveler Web parts too.
- **D-2 Provider channel route.** Proposal `/provider/payment-settings` with a sidebar item. Alternative: put it inside the services manager.
- **D-3 Staff refund list location.** Proposal: new item in the admin console under Staff. Alternative: a tab on an existing Staff screen.
- **D-4 Admin channel list label.** The list shows "TO #id" for every channel, including a provider's, because the backend returns no owner role. Proposal: leave as is (no backend change) and note it; alternative: add the owner role to the backend DTO later.
