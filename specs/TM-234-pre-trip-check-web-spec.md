# TM-234 (slice C) — Pre-trip check on the Web itinerary page

Status: covered by the approved TM-234 spec (`Capstone_BE/specs/TM-234-spec.md`, APPROVED 09/12/2026, §7 and §9).
The Manual-itinerary decision (option 1) was taken by the developer on 09/12/2026.
Backend contract: Capstone_BE PR #301 (slice A).

## Scope

On `/itinerary/[id]` (`ViewSuggestedItineraryPage`), for an **Active** itinerary whose first visit is **today or
tomorrow** (Asia/Ho_Chi_Minh):

1. Call `GET /api/v1/itineraries/{id}/pre-trip-check` once per itinerary version shown. A new version after a swap
   is checked again. Any HTTP, network or contract failure shows nothing. Only an abort rejects.
2. When `stops` is not empty, show a banner "Kiểm tra trước chuyến đi" above the weather card:
   - heading "Lịch trình ngày dd/MM cần xem lại";
   - for each flagged stop: its name and the risk texts sent by the backend;
   - "Tìm điểm trong nhà" for a `pre_trip.storm` stop, which opens the existing suggestions dialog with
     `kind=Replace&indoorOnly=true`;
   - "Tìm điểm thay thế" for a closure risk (`pre_trip.poi_inactive` / `pre_trip.poi_closed`), which opens the
     existing Replace suggestions;
   - "Chưa kiểm tra được dự báo thời tiết; chỉ kiểm tra giờ mở cửa." when `weatherAvailable` is false.
3. Each flagged stop in the timeline shows a "Cần xem lại" badge whose tooltip is the risk text.
4. The actions are shown only when the stops can be changed: the viewer is the owner, the trip is not navigating,
   and the itinerary has a scheduling request (`schedulingRequestId > 0`). A Manual itinerary still shows the
   banner and badges, without actions (spec §9).
5. A chosen suggestion is applied with the existing `PUT /items` flow. A mandatory stop keeps the existing
   confirmation, and the indoor filter is kept through it.

## Out of scope

Day-level Info tips (the weather card already shows them), push notifications (Mobile, slice D), and any new route.

## Acceptance

- Tomorrow + storm stop: banner, badge, and the indoor dialog requests `indoorOnly=true`.
- A Draft itinerary, or one more than a day ahead: no request.
- A Manual itinerary: banner without buttons.
- `npm test`, `npm run lint`, `npm run typecheck`, `npm run build` all pass.
