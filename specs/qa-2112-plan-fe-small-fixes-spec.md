# QA 2026-12-21 `/plan` — small FE fixes (spec)

Source: `tripmate-plan-qa-master-2026-12-21.md`, cross-checked against `develop` on 2026-12-21.
Branch: `fix/qa-2112-fe-small`. Scope is the Web `/plan` and `/itinerary/{id}` screens only. No BE, DB or Mobile change.
Status: approved by the developer with the changes below (decisions D1–D4). Plan: `plans/qa-2112-plan-fe-small-fixes-plan.md`.

## Scope

| Ticket | Change | Status in branch |
|---|---|---|
| QA-01 (FE part) | No sunscreen advice when the plan starts between 17:00 and 05:59 (Vietnam time), **or** when the weather tips report `summary.maxUvIndex < 3`. | Night rule coded test-first and passing. UV rule not started. |
| QA-09 | Budget field: whole VND only, greater than 0, at most 9.999.999.999. Error shows while typing; an invalid amount is not echoed in the summary chips. | Coded test-first, passing. Kept as is. |
| QA-16 | Stay duration: show the existing error message while typing when the value is not a whole number in 15–600 (or is empty), and disable "Xếp lại lịch" until fixed. No soft warning. | Not started |
| QA-20 | Breadcrumb shows the id of the itinerary on screen (`itinerary.itineraryId`), not the id in the URL. | Not started |
| QA-22 (address part) | `ItinerarySuggestionsDialog` and `ItineraryStays` (`src/features/stays/TravelerStays.tsx`) strip the postal code with `withoutPostcode`. The helper moves to `src/lib/` so `stays` does not import from `scheduling`; `itineraryPresentation.ts` re-exports it. | Not started |
| QA-05a | "Tạo lịch cho ngày kế tiếp" starts at the **latest `todayOpenTime`** among the places chosen on the form, keeps the requested duration, and falls back to `08:00` when no chosen place has hours. | Not started |
| QA-05b | Show **every** "drop places" option the server returns, in **both** `InfeasibleScheduleDialog` and `LatePlanConfirmDialog`. `veryLatePlanOf` (`src/features/scheduling/utils/travelFeasibility.ts`) keeps all drop options instead of the first. The F03 case (Bà Nà + VinWonders) goes through `LatePlanConfirmDialog`. | Not started |

## Out of scope

Recorded design decision (not changed here):
- QA-13: the message for an overnight range ending at 06:00 or later ("Giờ kết thúc phải sau giờ xuất phát.") was chosen on purpose (BUG-14).

Separate FE/BE task (needs its own spec):
- QA-08: end-point picker without address search.
- QA-10: multi-day 422 without the recovery dialog.
- QA-01 BE part (reject night windows, cap waiting), QA-05 429 quota, QA-02/03 POI data.

Other:
- QA-22 `title = "Generated itinerary - …"`: a sentinel that Web and Mobile recognise on purpose.
- QA-23 blank trip title: already trimmed to `null`; correct.
- QA-16 soft warning for stays above 3× the usual: `ItineraryDetailItemDto` has no `averageVisitDurationMinutes`.
- QA-06, QA-07, QA-12, QA-14, QA-15, QA-18, QA-19, QA-21, QA-24: not confirmed from code; need a run on the real app.

## Decisions (answers to the open questions)

- **D1 (QA-05a):** the window comes from `todayOpenTime` of the `SelectablePoi` already on the form. `PlanFeasibilityDto` does not return an opening time, so the server preview is not used. This is best-effort: `todayOpenTime` is today's opening time, not tomorrow's.
- **D2 (QA-16):** no soft warning in this task; only inline validation `[15, 600]`, whole number.
- **D3:** the QA-01 night rule and QA-09 stay as already coded. QA-01 gains the UV rule.
- **D4:** the `withoutPostcode` move to `src/lib/` is allowed to avoid a cross-feature import.

## Acceptance criteria

1. QA-01: a plan starting at 01:00 or 05:59 shows "Chuẩn bị nước uống và điện thoại đầy pin…" without "kem chống nắng". A plan starting at 06:00–16:59 shows it only when the weather tips are unknown (`null`) or `summary.maxUvIndex >= 3`; with `maxUvIndex < 3` it is hidden.
2. QA-09: typing `-1`, `0`, `100.5` or `9999999999999` shows the matching message under the field immediately; none of them appears in the summary; submit stays blocked.
3. QA-16: typing `14`, `601`, `30.5` or an empty value shows "Thời gian dừng mỗi điểm phải từ 15 đến 600 phút." at once (not only after the click) and disables "Xếp lại lịch"; a valid value clears the message and enables the button.
4. QA-20: after a save that raises the version, the breadcrumb reads "Lịch trình #<id shown in the header>".
5. QA-22: no 5–6 digit postal code appears in addresses of the suggestion dialog or of `ItineraryStays`; house numbers keep their digits.
6. QA-05a (best-effort): with a chosen place whose `todayOpenTime` is `18:00:00`, the next-day button offers a window starting at 18:00 with the requested duration, capped at 23:59; with no `todayOpenTime` on any chosen place it offers `08:00` as today.
7. QA-05b: when the server returns several "drop places" options, each dialog shows one button per option, and each button drops exactly that option's places. Identical options are shown once.

## Verification

`npm run lint && npm run typecheck && npm run build`, plus the full `npm test`. Failures that already exist on `develop` are reported by name.
