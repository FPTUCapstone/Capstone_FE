# UC-10 · Start later and open days in the "cannot plan" dialog

Status: **approved by the project owner on 22/12/2026** with the Backend change
`specs/UC10-same-day-travel-realism-spec.md` (§3.5, decision D5) in `Capstone_BE`.

## Scope

The preview response (`POST /api/v1/scheduling-requests/preview`) gains two additive fields:

- `options[].kind = "StartLater"`: the same window length, started later, when a chosen place opens after the start.
- `blockedPlaces[].openDays`: the days a place closed that day opens (0 = Sunday), null for any other reason.

## Behaviour

- `parsePlanFeasibilityResponse` reads `StartLater` (string or index 5) and `openDays` (integers 0–6 only). Unknown kinds
  are still skipped.
- `InfeasibleScheduleDialog` shows "Bắt đầu muộn hơn (hh:mm) & tạo lại" and applies the offer through the existing
  start-time handler, as for "Bắt đầu sớm hơn".
- A place closed that day reads "Đóng cửa ngày bạn chọn · Mở cửa: Thứ 4, Thứ 5, Chủ nhật" (Monday first). Without
  `openDays` the old sentence stays.

## Out of scope

Other Backend changes of the same release (same-day plans, buffers by mode, rush hours, unknown prices, refusal
messages) need no Web change: they arrive as planned times and Vietnamese messages the form already shows.
