# TM-253 · Service terms and deadlines (Web): plan

| # | Task | Files | Tests |
|---|---|---|---|
| W1 | Shared rules (deadline, lead time, cancellation rule) and the table component | `serviceTerms.ts`, `ServiceCancellationTerms.tsx` | `serviceTerms.test.ts`, `ServiceCancellationTerms.test.tsx` |
| W2 | Booking form: slot filter, deadline, table, expected price, new error codes, wording | `CommercialServiceDetailBooking.tsx`, `commercialServiceApi.ts`, `TravelServicesQuickDrawer.tsx` | `CommercialServiceDetailBooking.terms.test.tsx` |
| W3 | Slip: table, provider note, frozen or legacy terms line | `ServiceConfirmationSlip.tsx` | `ServiceConfirmationSlip.terms.test.tsx` |
| W4 | Provider: restaurant pay at venue only, note label, W104 `canCancel` | `PaymentPolicyPanel.tsx`, `ProviderServicesManager.tsx`, `HotelRoomsManager.tsx`, `BookingDecisionOutcomeView.tsx`, `providerBookingService.ts`, `types/index.ts` | `PaymentPolicyPanel.test.tsx`, `W104BookingDecisionOutcome.test.tsx` |

Before the PR, run `npm test`, `npm run lint`, `npm run typecheck` and `npm run build`.
