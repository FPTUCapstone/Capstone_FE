# UC-52 · Lunch breaks and special closures (batch D) — Web

Status: **approved by the developer (datmnt-dev) on 22/12/2026** (option "full"). Backend contract and decisions:
Capstone_BE `specs/UC52-opening-breaks-closures-spec.md` (B1–B7). Stacked on `feature/uc52-opening-hours-status`
(batch C, FE#373).

## Scope

| Screen | Change |
| --- | --- |
| Staff create / update POI, "5. Giờ mở cửa" | Each open day has an optional "Nghỉ trưa" pair (from – to). Both or none; strictly inside the day's hours. Sent as `openingBreaks`. "Áp dụng cho tất cả" copies Monday's break too. |
| Staff update POI page | New section "Lịch nghỉ đặc biệt", outside the main form like the contact and tips sections: the upcoming special days with "Xóa", and a form to add or replace one date (closed all day, or own hours; optional note ≤ 200). Past dates are refused on the client and by the Backend. |
| Proxy | `GET /api/admin/pois/{id}/opening-exceptions`, `PUT`/`DELETE /api/admin/pois/{id}/opening-exceptions/{yyyy-MM-dd}`; same session, origin and id checks as the other POI routes; only the contract fields are forwarded. |
| Public POI page | The weekly table shows "07:30–11:30, 13:30–17:00"; the status chip reads "◐ Đang nghỉ trưa" during the break; "Lịch nghỉ đặc biệt" lists the upcoming special days. |
| POI drawer (Explore) | The weekly table shows the break; up to three upcoming special days. |

Every new field is optional: an older Backend shows the page as before.

## Acceptance criteria

1. Create and update send `openingBreaks` only for open days with a complete break; an invalid break blocks the save on
   the field of that day.
2. Update prefills the stored breaks and sends them back.
3. The special-days section lists, adds, replaces and removes days, and shows the Backend's error messages.
4. Travelers see the break, the break state and the special days only when the Backend sends them.
5. `npm run lint`, `npm run typecheck`, `npm run build` and the touched tests pass.
