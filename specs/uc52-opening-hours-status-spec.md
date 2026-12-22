# UC-51/52 · Estimated opening hours (batch C) — Web

Status: **approved by the developer (datmnt-dev) on 22/12/2026.** Backend contract and decisions: Capstone_BE
`specs/UC52-opening-hours-status-spec.md` (H1–H5). Report 3 asks for an opening-hours table per weekday and does not
say how sure the hours are; this batch lets Staff mark hours as a TripMate estimate and shows that to travelers.

## Scope

| Screen | Change |
| --- | --- |
| Staff create and update POI form, section "5. Giờ mở cửa" | When hours are entered, a choice "Nguồn giờ mở cửa": "Đã xác minh" (default) or "Ước tính". Sent as `openingHoursStatus`. An older backend without the field reads as "Đã xác minh". |
| Public POI page (`/pois/{id}`) | Under "Lịch mở cửa tuần": "Giờ mở cửa ước tính: …" when the status is `Estimated`. |
| POI drawer (Explore) | "Giờ mở cửa ước tính" under "Giờ mở cửa" when `Estimated`. |
| Scheduling place picker | The hours badge reads "05:00–23:00 (ước tính)" when `Estimated`. |

Nothing changes for `Verified` hours. No new route, no new state.

## Acceptance criteria

1. Create sends `openingHoursStatus: "Verified"` unless Staff chose "Ước tính".
2. Update prefills the stored status and sends it back; a detail without the field prefills "Đã xác minh".
3. A 400 on `openingHoursStatus` is shown on the new field.
4. The three traveler-facing labels appear only for `Estimated`.
5. `npm run lint`, `npm run typecheck`, `npm run build` and the touched tests pass.
