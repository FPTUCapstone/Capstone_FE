# QA 2026-12-21 `/plan` — small FE fixes, round 2 (spec)

Source: `tripmate-plan-qa-master-2026-12-21.md`, checked against `develop` (67e14d7a) and against the live site on 2026-12-21 (read-only, 375 px viewport).
Branch: `fix/qa-2112-fe-small-2`, cut from `origin/develop`. Independent of PR #359 (round 1); both touch `CreateSchedulingRequestForm.tsx` in different places.
Scope: Web only. No BE, DB or Mobile change.
Status: **approved by the developer** with the decisions D1–D3 below. Plan: `plans/qa-2112-plan-fe-small-fixes-2-plan.md`.

## What the live check found

| Ticket | Finding |
|---|---|
| QA-19 banner | Confirmed in code. `handleApplyDay1HoursToAll` clears the per-day field errors but not `feedback`, so the red "Thông tin chưa hợp lệ" banner stays. |
| QA-19 preset | On the live site, with Day 1 set to 10:00–13:00 and the trip switched 4 → 2 → 1, the one-day form shows 08:00–16:00. Day 1's hours are lost, because the one-day window (`startTime`/`endTime`) is separate state from `tripDayHours`. The preset highlight is derived from `startTime`/`endTime`, so it is always consistent with the two inputs. |
| QA-19 POI snapshot | Switching 1 → 3 does not bring back the removed POI. By design: the info banner has a "Hoàn tác" button. |
| QA-12 | Confirmed in code (`CreateSchedulingRequestForm.tsx` ~2210). The exploration picker gets a fixed `radiusKm=100`; the "places to visit" picker gets `null`, so it has no radius label and no radius limit. |
| QA-21 | Confirmed while scrolling: the 48 px support FAB (`fixed bottom-4 right-4`) covers controls at the right edge. At rest and at the end of `/plan` and `/itineraries` nothing is covered. |
| QA-07 | `/itinerary/1959` is not wider than the screen at 375 px (not reproduced). On `/itineraries` the last filter pill is cut at the edge: the strip scrolls sideways with the scrollbar hidden and no hint. |

## Decisions

- **D1 (Q1, QA-19b): A.** Going to 1 day starts the one-day window from Day 1's hours when they are a valid window; otherwise the current one-day window stays.
- **D2 (Q2, QA-12): B.** The "places to visit" (`mandatory`) picker searches with the slider's radius, so POIs farther than R are not listed, and its header says how far it searches. The exploration picker keeps 100 km around the start point. **Superseded on 2026-12-22:** this contradicted the UC-10 phase 1 rule (Capstone_BE `specs/UC-10-trip-planning-phase1-spec.md`: the radius only bounds what the system suggests). The `mandatory` picker has no radius limit again; its header says so and names what the distances are measured from.
- **D3 (Q3, QA-21): A.** Closed as accepted. No change to `SupportChat`.
- Approved without a question: QA-19a banner, QA-07 wrap, keep "Hoàn tác" for the removed POI.
- Developer's call on wording, refined by me: the header of the `mandatory` picker names the centre that the search really uses. The centre is `explorationPoi ?? startPoint` (the same one the radius map shows as "Tâm ★"), so the header reads "Tìm trong {R} km quanh khu vực khám phá", or "… quanh điểm xuất phát" when no exploration area is chosen.

## Refinements made while coding (flagged to the developer)

- QA-19b: a Day 1 still on the default window (`DEFAULT_TRIP_DAY_WINDOW`, 08:00–20:00) is **not** carried back. Day 1's hours are seeded with that default and not from the one-day window, so a 1 → 3 → 1 round trip would otherwise replace the traveler's one-day hours (e.g. 09:00–12:00) with 08:00–20:00.
- QA-12: only the search tab of the `mandatory` picker uses the radius. The "Yêu thích" tab (`searchSelectablePoisPage`, `favoritesOnly`) is unchanged, as it is for the exploration picker.
- QA-12: the existing test "must-see search has no radius limit" asserted the old behaviour and was changed to the approved one (D2).

## Scope

| Ticket | Change |
|---|---|
| QA-19a | The "Thông tin chưa hợp lệ" banner goes away as soon as no field error is left (after "Áp dụng giờ Ngày 1…", or after fixing the fields by hand). Only that validation banner is cleared; other feedback (day-limit notice with "Hoàn tác", server errors) is untouched. |
| QA-19b | Switching from 2+ days to 1 day: if Day 1's hours are a valid window (`validateTripDayWindow`), `startTime`/`endTime` take them; otherwise they stay. Switching to more days keeps today's behaviour. |
| QA-12 | `CreateSchedulingRequestForm` passes `radiusKm={searchRadiusKm}` to the `mandatory` picker (when it has a centre). `PlacePickerDialog` gets an optional prop for the centre's name and uses it in the header. The `exploration` picker is unchanged (100 km around the start point). The `lodging` and `start` pickers are unchanged. |
| QA-07 | The filter pills on `/itineraries` wrap onto a second row instead of scrolling sideways with a hidden scrollbar. |
| QA-21 | None (D3). |

## Addition: time fields that non-technical users can fill in (requested by the developer)

Request: the time fields of the planner should let people pick the time, not force them to type `HH:mm`. Chosen: option 1 + automatic colon.

What exists today: the one-day form has a picker (`TimeInputField` inside `CreateSchedulingRequestForm.tsx`: hour and minute lists in 24h, quick times), opened by clicking a text field, and the field still accepts typing. The multi-day editor (`TripDayHoursEditor.tsx`, up to 4 days x 2 fields) has plain text fields only, with no picker.

| Item | Change |
|---|---|
| TM-1 | Move `TimeInputField` to its own file `src/features/scheduling/components/TimeInputField.tsx` and use it in both forms. Same look and same picker content as today; no change to the one-day form's behaviour. |
| TM-2 | `TripDayHoursEditor` shows the same picker for each of its 2 x N fields (hour list, minute list, quick times). One picker open at a time; Escape or a click outside closes it. The left field's picker opens to the right, the right field's to the left, so it stays on screen at 375 px. |
| TM-3 | Each field has a visible clock button (accessible name "Mở bảng chọn thời gian …", which must not repeat the field label (a label lookup would find two controls)), not only the small arrow, so people see that a picker exists. Clicking the field still opens it. |
| TM-4 | Typing adds the colon after the first two digits **only when they are an hour from `00` to `23`**: `0800` becomes `08:00`, `080` becomes `08:0`, `130` becomes `13:0`. Three or four digits that start with something above 23 are left alone (`830` stays `830`, `2500` stays `2500`), so that leaving the field can complete `830` to `08:30`. A value that already has a colon is left as typed. Nothing else is reinterpreted while typing (`25` stays `25`, and the existing error message shows). Known limit: `130` is read as 13:0, so 1:30 must be typed `0130`. |
| TM-5 | On leaving the field, a short time is completed when the result is a valid time: `8` → `08:00`, `830` → `08:30`, `8:30` → `08:30`. An invalid result is left as typed so the error message can explain it. |

Out of scope for this addition: a native `<input type="time">`, 12-hour display, the date picker, the "Giờ mở cửa" fields elsewhere, and changing the quick-time lists.

Acceptance criteria for the addition:
6. In the multi-day form every day's start and end field opens the hour/minute picker; choosing hour 09 and minute 30 sets `09:30` for that day only (`onChangeDay` with that day's index).
7. Typing `0800` into any time field shows `08:00`; leaving a field containing `830` makes it `08:30`; `25:00` stays `25:00` and still shows the validation error.
8. The one-day form's existing picker tests keep passing without change, apart from any new accessible names.
9. Opening a picker closes the other one; Escape closes it.

## Out of scope

- Restoring removed POIs automatically when the day count goes back up.
- QA-06 and QA-15 (not reproduced), QA-14 (BE/data), QA-18 and QA-24 (solver / offline test), QA-21 code change.
- Dropping already chosen places when the radius slider is moved down after they were picked (the existing "outside radius" handling stays as it is).
- Everything already listed as out of scope in round 1.

## Acceptance criteria

1. After a failed submit shows "Thông tin chưa hợp lệ", pressing "Áp dụng giờ Ngày 1…" makes the banner disappear. Fixing the last invalid field by hand does too. A day-limit notice shown at the same time stays.
2. 4 days with Day 1 = 10:00–13:00 → 2 → 1 shows 10:00–13:00 in "Giờ xuất phát/kết thúc"; an invalid Day 1 leaves the previous one-day window; going from 1 day to more days changes nothing in the one-day window.
3. With the radius at 2 km, opening "+ Thêm địa điểm muốn ghé" searches with `radiusKm=2` around the exploration area (or the start point when there is no exploration area), and the header reads "Tìm trong 2 km quanh khu vực khám phá" (or "… quanh điểm xuất phát"). The exploration picker still searches with 100 km and says "quanh điểm xuất phát".
4. The `/itineraries` filter pills have no horizontal scroll container: all four are visible, wrapping when the width is short.
5. New behaviour has a test written first and watched failing. `npm run lint`, `npm run typecheck`, `npm run build` pass; the full `npm test` is compared with the known flaky list from round 1 (TourBooking*, CreateTourPackageView*, admin users page; weather/preTrip only under load).
