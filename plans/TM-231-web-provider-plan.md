# TM-231 Web — Implementation Plan

Spec: [`specs/TM-231-web-provider-spec.md`](../specs/TM-231-web-provider-spec.md) (APPROVED 10/12/2026 with proposals D-1 to D-4)
Branch/worktree: `feat/tm231-web-provider-payment` @ `D:/CapStone/.worktrees/tm231-fe`, base `origin/develop` `d6aca03a`
Status: **DRAFT, waiting for developer approval**

## 0. Baseline and dependencies

- Backend contract: `Capstone_BE` `develop` has slices A–C; cancel, refund confirmation, offers, the Staff refund list and the retired deposit are in **BE PR #305** (CI green on `55b399dc`, not merged, not reviewed). W2–W8 are written against that contract. The screens that need #305 (cancel, refund, offers, Staff list) cannot be checked against a real backend until it is merged and deployed; they are tested against mocked proxies, like the existing provider suites.
- Test runner: in this environment `npm test` and `vitest run` are unstable (random "Vitest failed to find the current suite", also on files nobody changed). Each task is verified with directory-scoped Vitest runs plus `npm run typecheck` and `npm run lint`; the full `npm test` and `npm run build` run at W10 and the result is reported as it is. CI (`frontend-validation`) is the reference.
- Provider UI text lives in `resources/vi.ts` and `resources/en.ts` (`hotelProviderVi` / English): every new string is added to both.

## 1. Rules for every task

- TDD: write the failing test first, then the minimal code, then refactor. Code written before its test is deleted and redone.
- Existing patterns are reused: `workflowRequest`/`WorkflowError` and strict parsers in the service layer, `proxyProviderWorkflow` (same-origin check, `Idempotency-Key` validation, `ServiceProvider` role, no secrets echoed), `ConfirmationDialog`, `StatusBadge`, `Toast`.
- Every mutation keeps the retry-safe `Idempotency-Key` map used by `providerBookingService.mutate`.
- No change to routing of other roles, to the admin channel screen access, or to Traveler Web behavior beyond status labels (D-1).
- Each task ends with: its focused tests, `npm run typecheck`, `npm run lint`, then a two-pass self-review (spec compliance, code quality). A Critical finding blocks the next task.
- No commit, push or PR without the developer's go-ahead.

## 2. Tasks

| # | Task | Files | Tests (Red first) | Spec |
|---|---|---|---|---|
| W1 | Types, parsers and error map: new statuses `AwaitingPayment`, `PaymentExpired`; detail fields (`paymentPolicy`, `amountDueOnline`, `amountPaid`, `paymentStatus`, `paymentDeadlineUtc`, `cancelledBy`, `cancellationReason`, `cancelledAtUtc`, `refundStatus`, `refundAmount`, `refundReference`); `CancelPayload`, `RefundPayload`; Vietnamese messages for the error codes in spec §4 | `src/features/hotel-service-provider/types/index.ts`, `services/providerBookingService.ts`, `services/workflowClient.ts`, `resources/{vi,en}.ts` | service tests: new statuses and fields parse; unknown status or malformed money/date still rejected; error code → message map | S3, S4, §4 |
| W2a | Booking proxy: operations `cancel` and `refund-confirmation` (body validation: reason 1–1000 trimmed, reference 1–100 trimmed, `rowVersion`), same-origin, key, role | `server/workflowProxy.ts`, `app/api/provider/service-booking-requests/[id]/{cancel,refund-confirmation}/route.ts` | `workflowTransport.test.ts` (+): method, id, key, role, body bounds, forwarded body has only allowed fields, 4xx passthrough | S4 |
| W2b | Payment policy proxy: GET/PUT, body `{ paymentPolicy }` with only `PayAtVenue`/`Full` (a `Deposit` request is rejected before reaching the backend) | `workflowProxy.ts` (or a sibling proxy), `app/api/provider/commercial-services/[serviceId]/payment-policy/route.ts` | proxy tests: methods, id, role, body, `Deposit` → 400 | S2 |
| W2c | Provider payment channel proxy: `proxyPaymentChannel` gets actor `provider` (role `ServiceProvider`, backend `/api/v1/provider/payment-channel` and `/verify`) | `src/features/operator/payment-settings/paymentChannelProxy.ts`, `app/api/provider/payment-channel/route.ts`, `app/api/provider/payment-channel/verify/route.ts` | `paymentChannelProxy.test.ts` (+): provider allowed, operator and admin tokens refused, no credential echoed | S1 |
| W2d | Stay offers proxy: `POST inquiries/{id}/offers` and `POST offers/{offerId}/withdraw` through the existing `stays` proxy | `app/api/provider/stays/[...segments]/route.ts` and its helper | proxy tests: allowed segments only, body `{ serviceId, quantity, totalPrice, note }` bounds, role | S5 |
| W2e | Staff refunds proxy: GET with `olderThanDays` (0..365), `pageNumber`, `pageSize` (1..100), Staff session only | `app/api/admin/service-bookings/refunds/route.ts` + helper | proxy tests: Staff only (Administrator, provider, traveler refused), query bounds | S6 |
| W3 | Service layer: `ProviderBookingService.cancelBooking` and `confirmRefund` (shared `mutate`); `PaymentPolicyService` (get/update); provider channel service (`paymentChannelService` with a `provider` base); stay offers service (create, withdraw, parse `offer`); `StaffRefundService` | `services/providerBookingService.ts`, new `services/paymentPolicyService.ts`, `src/features/operator/payment-settings/paymentChannelService.ts`, `src/features/stays/*` service, new `services/staffRefundService.ts` | service tests per call: URL, method, key reuse on retry and release on 4xx, strict response parsing | S1–S6 |
| W4 | S1 screen: `app/provider/payment-settings/page.tsx`, `PaymentSettingsScreen` takes an actor (`operator` or `provider`), sidebar item "Thanh toán", `ROUTES` entry; provider layout guard | `app/provider/payment-settings/page.tsx`, `PaymentSettingsScreen.tsx`, `ProviderSidebar.tsx`, routes constants | screen tests with provider actor: save, verify, status, masking; sidebar shows the item; operator screen tests unchanged and green | S1 |
| W5 | S2 panel: payment policy in the service editor; `Full` disabled with link to S1 when `onlinePaymentAvailable` is false; legacy deposit shown read-only | `components/services/ProviderServicesManager.tsx` (+ small `PaymentPolicyPanel.tsx`) | `ProviderServicesManager.test.tsx` (+): panel states, PUT payload has no percentage, 409 message | S2 |
| W6a | S3 list: statuses in filter and badges, labels in `StatusBadge` | `components/w103/ServiceBookingRequestsView.tsx`, `components/common/StatusBadge.tsx` | `W103BookingRequests.test.tsx` (+): new statuses filter and render | S3 |
| W6b | S4 detail, payment panel and timeline step; accept text and new errors | `components/w104/BookingDecisionOutcomeView.tsx` | `W104BookingDecisionOutcome.test.tsx` (+): panel only for prepaid, timeline, 422/409 messages | S4 |
| W6c | S4 cancel dialog (reason 1–1000, counter, refund warning for paid) and refund panel/form (reference 1–100, `RefundNotPending`, completed state) | `w104/BookingDecisionOutcomeView.tsx` + small `CancelBookingDialog.tsx`, `RefundPanel.tsx` | tests: reason and reference bounds, retry key, version conflict reloads, completed state shows reference | S4 |
| W6d | S4 outcome: hide the amount input for prepaid, payload without `actualAmount`; keep pay-at-venue as is | `w104/BookingDecisionOutcomeView.tsx`, `server/workflowProxy.ts` (`validateMutation` accepts a prepaid `Completed` without amount) | tests: prepaid sends no amount, pay-at-venue still requires it | S4 |
| W7 | S5 offers in `ProviderStays`: offer form (service select, rooms ≤ capacity, whole price, note), offer card with status/expiry/amount due, withdraw, replace notice, error mapping | `src/features/stays/ProviderStays.tsx` (+ `OfferComposer.tsx`, `OfferCard.tsx`), stay types | `StaysUiFlow` style tests: validation, create, withdraw, 409/422 messages, card statuses | S5 |
| W8 | S6 Staff refunds page: `app/admin/(console)/service-bookings/refunds/page.tsx`, table, filter, paging, empty state, Staff-only guard, nav item and breadcrumb | new `src/features/admin/service-refunds/*`, admin nav, `AdminBreadcrumbs.tsx` | screen tests: render, filter 3/7 days, paging, empty, access denial for Administrator and others | S6 |
| W9 | D-1 Traveler Web labels: `SERVICE_BOOKING_STATUS_LABELS` and pill for `AwaitingPayment`/`PaymentExpired`, refund info shown read-only; no new actions | `src/features/commercial-services/*` (labels, `TravelerServiceRequestsPage.tsx`) | tests: labels and read-only refund line | D-1 |
| W10 | Close-out: `docs/WEB_SCOPE_MATRIX.md` note for the added provider/Staff screens; full `npm test`, `npm run lint`, `npm run typecheck`, `npm run build`; keyboard and narrow-viewport check of the changed screens; PR description with traceability | docs, none | full suites; manual check list | §6 |

## 3. Verification (Definition of Done)

```powershell
npm install
npm test
npm run lint
npm run typecheck
npm run build
```
Plus: each spec §6 acceptance item is mapped to at least one passing test in the PR description; manual checks that were not possible are marked `NOT_VERIFIED`.

## 4. Risks and mitigations

| Risk | Mitigation |
|---|---|
| Backend PR #305 not merged: cancel, refund, offers and Staff list cannot be exercised end to end | Tests use mocked proxies; PR notes the dependency; no merge of the FE PR before #305 is deployed |
| Large views (`ServiceBookingRequestsView` 1111 lines, `BookingDecisionOutcomeView` 1004, `ProviderServicesManager` 1371, `ProviderStays` 686) | Extract small components for new panels instead of growing the files; touch existing code only where behavior changes |
| Reusing `PaymentSettingsScreen` for providers could change the operator screen | Actor parameter with the operator default; operator tests must stay green |
| `Deposit` data from before the backend change | Read-only label, never sent back (proxy rejects it) |
| Unstable local Vitest | Directory-scoped runs per task, CI as reference, honest reporting |

## 5. Out of plan

Traveler screens (Mobile spec next), Traveler Web payment/cancel/offer actions, changing channel approval access, owner label in the admin channel list, Report 3 and `Capstone_Docs`.
