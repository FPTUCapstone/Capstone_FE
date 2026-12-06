# Spec: Audit 2026-12-04 — P1/P2 FE fixes (TM-98, TM-58, TM-70, TM-228, TM-39)

## Source

Comprehensive acceptance audit 2026-12-04, Frontend (Web) findings assigned to this session:
P1-TM98-1 (FE part), P1-TM58-1 (FE part), P1-TM70-1 (FE check only), P2-TM228-1, P2-TM228-2 (FE part), P2-TM39-1.

## Scope (in)

1. **P1-TM98-1 (FE alias gap).** `src/features/admin/create-poi/services/poi-contract.ts`
   `commercialCategories` set is missing two vehicle-rental aliases that Backend PR #256
   (merged into `Capstone_BE_tm82`, commit `a6150e21`) added to
   `TripMate.Domain.Constants.PoiCategoryNames.VehicleRentalAliases`:
   `"VehicleRental"` and `"Thuê phương tiện"`. BE's canonical alias list (case-insensitive
   match) is: `Vehicle`, `Vehicle Rental`, `VehicleRental`, `Thuê xe`, `Thuê phương tiện`.
   FE currently has only `vehicle`, `vehicle rental`, `thuê xe` (lower-cased, since
   `isCommercialPoiCategory` lower-cases before comparing). Add the two missing aliases,
   lower-cased, to keep FE's commercial-category detection for Create POI aligned with BE.

2. **P1-TM58-1 (FE part).** `src/features/public/pois/components/AddPoiToItinerary.tsx`
   lets a Traveler attempt to add a POI into any itinerary returned by
   `listMyItineraries`, as long as `canManage && schedulingRequestId !== null &&
   openNavigationSessionId === null`. It does not consult itinerary/trip lifecycle status
   (Completed / Cancelled / RouteFinished) before showing the itinerary as a selectable
   target, and `addPoi()` only re-checks `canManage`, `isNavigationInProgress`, and
   `schedulingRequestId` on the detail fetch — not lifecycle status. A parallel BE change
   (`AdjustItineraryItemsCommandHandler`) is being made by another agent to reject the
   write server-side; this FE task only needs to stop the UI from offering/calling the
   action for a finished/cancelled itinerary, and to surface a clean message if the BE
   still rejects the call.
   - `ItinerarySummaryDto` / itinerary detail DTO must be checked for an existing
     lifecycle/status field usable to detect Completed/Cancelled/RouteFinished before
     deciding the exact FE guard (see Plan step 2 for the concrete field found).

3. **P1-TM70-1 (FE check only).** Audit per task: verify whether `ExploreToursPage`
   /`tourQuery.ts` apply any FE-side filtering or re-interpretation of tour availability
   by date that could conflict with the BE fix (BE no longer returns past dates as
   available). Investigation finding: FE only builds/forwards `startDate`/`endDate`/
   `departureDate` query params to BE (`buildBackendTourQuery`) and renders whatever BE
   returns; `validateTourFilters` only validates format/range of user-entered dates, it
   does not independently decide "availability". **Conclusion: no FE code change
   required for TM-70.** This is documented here as the verification record per the task
   instructions ("nếu không có gì cần sửa ở FE, ghi rõ 'không cần sửa FE'").

4. **P2-TM228-1 (role-swapped nav links).** `src/components/navigation/AdminNavigation.tsx`
   lines ~61-94: the `!isStaffUser` branch (i.e. shown to Administrator, hidden from
   Staff) renders "Tour Reviews" (`ROUTES.admin.tourReviews`) and "Active Trips"
   (`ROUTES.admin.activeTrips`) links. Per SRS ownership (`docs/WEB_SCOPE_MATRIX.md` §B:
   Staff owns "monitors active trips and platform bookings"; UC-57/58 area is Staff-only
   operational, not Administrator governance) and the audit finding, these two links must
   show **only for Staff**, not Administrator. Reports and Refund Disputes and Audit Logs
   stay Administrator-only (unaffected — those are correctly Admin-only governance
   screens per SRS §B Administrator ownership).

5. **P2-TM228-2 (FE part — mustChangePassword bypass).** Three route files under
   `app/admin/catalogue/points-of-interest/` (`page.tsx`, `new/page.tsx`,
   `[id]/edit/page.tsx`) sit outside the `app/admin/(console)/` route group, so they
   never go through `(console)/layout.tsx`'s
   `if (session.mustChangePassword) return redirect('/admin/first-password');` guard.
   Each of the 3 pages already independently verifies the sealed session and redirects
   unauthenticated/unauthorized users; add the same `mustChangePassword` redirect
   (to `/admin/first-password`) to each, consistent with the console layout's behavior,
   without restructuring routing (moving these routes into the `(console)` group is out
   of scope — bigger structural change, not requested, and would alter the admin shell
   wrapping already present in these 3 pages).

6. **P2-TM39-1.** `src/features/admin/catalogue/components/PoiCatalogListView.tsx`:
   - The page-header "Create New POI" action (line ~129-137) and the empty-state
     "Create New POI" action (line ~412-419) render unconditionally for any role,
     including Administrator, who gets Access Denied when following the link (the
     `new/page.tsx` route hard-blocks non-Staff with `AdminAccessDeniedView`). Both
     Create actions must be Staff-only.
   - The per-row "Edit" link (line ~332-341) renders for `role === 'Staff' ||
     role === 'Administrator'` regardless of `poi.status`. Per the established
     codebase convention for lifecycle-gated edit affordances (`UpdatePoiPage.tsx`
     already blocks editing an Inactive POI — "This point of interest is inactive and
     cannot be edited", form fully disabled; `OperatorTourListView.tsx` hides "Chỉnh sửa"
     for `Inactive` tours and shows a view-only link instead), the Edit link for an
     Inactive POI must be hidden. The existing "Preview" link (always shown, links to
     the public `/pois/{id}` detail view) already serves as the read-only affordance for
     an Inactive row, so no new link is introduced — Edit is simply not rendered when
     `poi.status === 'Inactive'`.
   - "Preview" itself is unaffected (correct for both roles and both statuses).
   - "Deactivate" (Administrator-only, Active-only) is already correctly gated — no
     change.

## Scope (out)

- Backend `AdjustItineraryItemsCommandHandler` change (owned by a parallel agent).
- Any BE change to `PoiCategoryNames.cs` (already merged upstream; FE only mirrors it).
- Restructuring `app/admin/catalogue/points-of-interest/**` into `(console)`.
- Any change to Mobile.
- Any change beyond the 5 files identified above plus their existing test files.

## Acceptance criteria

1. `isCommercialPoiCategory('vehiclerental')` and `isCommercialPoiCategory('thuê phương tiện')`
   both return `true` (case-insensitive, matching BE's alias behavior).
2. `AddPoiToItinerary` does not offer a Completed/Cancelled/RouteFinished itinerary as a
   save target, and shows an existing-pattern error message if the BE still rejects the
   write (defense in depth; BE fix lands separately).
3. `AdminNavigation` shows "Tour Reviews" and "Active Trips" only when `role === 'Staff'`;
   Administrator no longer sees them; Staff does.
4. All three POI Catalogue routes redirect a `mustChangePassword` session to
   `/admin/first-password`, matching `(console)/layout.tsx` behavior.
5. `PoiCatalogListView`: "Create New POI" (both occurrences) renders only for
   `role === 'Staff'`. The per-row "Edit" link does not render when
   `poi.status === 'Inactive'`, for any role.
6. `npm run lint`, `npm run typecheck`, and the relevant `npm test` suites pass for all
   touched files; pre-existing tests that encoded the old (incorrect) behavior are
   updated to reflect the corrected behavior, not deleted or skipped.
7. TM-70 FE: documented as "no FE change required" with the investigation evidence above.

## Risks / notes

- `PoiCatalogListView.test.tsx` currently has an explicit assertion that Edit shows on
  both Active and Inactive rows ("preserving... on both Active and Inactive rows") and a
  comment "unchanged Create/Preview affordances" — these are pre-existing tests encoding
  the exact bug the audit flagged. They must be updated as part of this fix, per
  AGENTS.md "Bug fixes should include regression tests... Preserve the existing
  test-first workflow... add or update tests alongside changed behavior."
- No visual Web screen is being added; only conditional rendering within existing
  screens, so no new Screen Specification / Stitch approval is required per AGENTS.md
  "Architecture" section (that gate applies to new visual screens, not conditional
  guards on existing ones).
