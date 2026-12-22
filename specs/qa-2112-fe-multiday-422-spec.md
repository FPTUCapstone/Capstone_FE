# QA 2026-12-21 — remaining FE items: multi-day 422 shortcuts (QA-10) and the end-point search hint (QA-08)

Source: `tripmate-plan-qa-master-2026-12-21.md`, checked against `develop` (FE) and `origin/develop` (BE) on 2026-12-21.
Branch: `fix/qa-2112-fe-multiday-422`, cut from `origin/develop`. PR #362 (round 2) is still open and edits other parts of `CreateSchedulingRequestForm.tsx`. If #362 merges first, merge `develop` into this branch and rerun the form tests.
Scope: Web only. No BE, DB or Mobile change.
Status: **spec approved by the developer on 2026-12-22 (Q1 = A, Q2 = A with general wording, Q3 = A). Plan pending approval.**

## What the code check found

| Ticket | Finding |
|---|---|
| QA-10 | In multi-day mode a `422` only fills the red banner (`useMultiDayTripSubmit` + `CreateSchedulingRequestForm.tsx` ~line 924). This is deliberate today: multi-day has no `preview` call and a test asserts that `InfeasibleScheduleDialog` is never opened. The BE answer for `POST /trips` carries only `code`, a Vietnamese `detail` and, sometimes, `dayNo`. It has **no blocked places and no suggested options** (the one-day dialog is built from `PlanFeasibilityDto` of the preview). The code `planning.constraints_infeasible` is the same for budget, hours and radius. So the one-day "1-click fix" (raise the budget to a number, drop a named place) cannot be built from this answer without guessing from the text. |
| QA-08, end picker | The end point is sent as `endPoiId` only (`CreateSchedulingRequestCommand.EndPoiId`, `CreateTripCommand.EndPoiId`); the BE has no end latitude/longitude. An address from the geocoder has no POI id, so `allowAddresses` for the end picker cannot work without a BE change. The searches that returned 0 ("Sân bay Quốc tế Đà Nẵng", "Công viên Châu Á", "Bảo tàng Chăm") are a BE search/alias matter. |
| Favorites tab | The "Yêu thích" tab of the "places to visit" picker does not filter by the radius (PR #362 left it as is). |

## Decisions (developer, 2026-12-22)

- **D1 (QA-10) = A.** Shortcut buttons on the banner that jump to the likely cause. They never change a value by themselves.
- **D2 (QA-08) = A.** One hint line when the end-point search finds nothing. The wording is general (it does not single out airports): *"Điểm kết thúc cần là địa điểm có trong TripMate. Địa chỉ tự do hiện chỉ hỗ trợ ở Điểm xuất phát."*
- **D3 (Favorites tab) = A.** Leave the radius out of the favorites tab. No change.
- **D4.** The BE items go to the BE backlog, not this PR: search aliases and ranking (the three keywords above), an end latitude/longitude, and `blockedPlaces` / `options` in the `422` of `POST /trips`.

## Scope

| Item | Change |
|---|---|
| QA-10 | When `POST /trips` returns `422` with code `planning.constraints_infeasible` (or no code), the red banner shows shortcut buttons, each only when it applies: **"Tăng ngân sách"** when a budget is set: opens "Tùy chọn thêm" and focuses the budget field. **"Bỏ bớt điểm muốn ghé"** when places are chosen: opens "Tùy chọn thêm" and focuses the places block. **"Chỉnh giờ Ngày N"** when the answer names `dayNo` (1 ≤ N ≤ day count): focuses that day's start field. The banner text is unchanged. Other 422 codes (`trip.lodging_unavailable`, place used on another day) get no buttons. |
| QA-08 | `PlacePickerDialog` gets an optional `emptyHint` text, shown under "Không có địa điểm phù hợp." only when a search text was typed and the list is empty (and there is no search error). The form passes it for the end-point picker only. No change to the geocoder, the payload or the search. |

## Out of scope

- A `InfeasibleScheduleDialog` for multi-day with real options (BE backlog, D4).
- Addresses as the end point (BE backlog, D4).
- Search aliases and ranking (BE backlog, D4).
- QA-06, QA-15 (not reproduced), the radius on the favorites tab (D3), QA-18, QA-24.

## Acceptance criteria

1. A multi-day submit that returns `422` with a budget set and places chosen shows the banner with "Tăng ngân sách" and "Bỏ bớt điểm muốn ghé". "Tăng ngân sách" opens "Tùy chọn thêm" (if closed) and focuses the budget field; "Bỏ bớt điểm muốn ghé" opens it and focuses the places block.
2. With `dayNo = 2` in the answer (and a 3-day trip) the banner also shows "Chỉnh giờ Ngày 2", which focuses `Giờ bắt đầu Ngày 2`. A `dayNo` outside 1…day count shows no such button.
3. With no budget, no budget button; with no chosen places, no places button; with none applicable, the banner is as today.
4. A 422 with code `trip.lodging_unavailable` shows no shortcut buttons. The one-day dialog, the `429` countdown and every other multi-day error are unchanged; the existing test "NEVER calls preview or opens InfeasibleScheduleDialog" stays green. A later notice (validation, day-limit) replaces the shortcut banner as before.
5. The end-point picker shows the hint after a typed search with no result and not before (empty box, results present, or an error show no hint); the start, exploration, places and stay pickers never show it.
6. New behaviour has a test written first and watched failing. `npm run lint`, `npm run typecheck`, `npm run build` pass; the full `npm test` (3 workers, 30 s timeout) has no failure that `develop` does not have.
