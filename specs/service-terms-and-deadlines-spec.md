# TM-253 · Service terms and deadlines (Web)

The project owner approved this on 22/12/2026. Backend contract: Capstone_BE `specs/TM-253-service-terms-and-deadlines-spec.md`.

## Scope

Traveler service booking (restaurant and vehicle) and the confirmation slip, plus the provider payment policy panel, service form and W104 booking detail.

## Acceptance

1. Slots that start less than 1 hour from now are not offered. A `ServiceBooking.TooSoon` reply reloads the availability.
2. After a slot is picked, the form shows "Đối tác trả lời trước <min(now + 24 h, start − 30 min)>". The receipt shows the same deadline. No text says "trong 24 giờ" any more.
3. The service detail and the slip show TripMate's cancellation table: refund tiers for prepaid, free cancellation for pay at the venue. The provider text appears only as "Lưu ý từ đối tác", with a line saying it does not change the refund.
4. The submission sends `expectedPriceAmount` and `expectedPriceUnit`. `ServiceBooking.PriceChanged` reloads the service and explains it.
5. The slip says when the terms were frozen (`termsSavedAtUtc`). A booking without it says that its details are the provider's current ones.
6. The payment policy panel offers only pay at the venue for a restaurant.
7. The service form labels the field "Lưu ý cho khách" and says it does not change the refund.
8. W104 shows the cancel action from the server's `canCancel`. An older backend without the flag keeps the previous client rule.
