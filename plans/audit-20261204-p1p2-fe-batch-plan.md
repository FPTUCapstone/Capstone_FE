# Plan: Audit 2026-12-04 — P1/P2 FE fixes

Spec: `specs/audit-20261204-p1p2-fe-batch-spec.md`

Each task below: write/update a failing test first (or a test asserting the corrected
behavior), make the minimal change to pass it, then move to the next task. Lint/
typecheck/build run once at the end for the whole batch (all touched files are small
and independently testable).

## Task 1 — P1-TM98-1: FE vehicle-rental aliases

Files: `src/features/admin/create-poi/services/poi-contract.ts`

- BE source of truth read directly (`D:/CapStone/Capstone_BE_tm82`, commit `a6150e21`,
  `src/TripMate.Domain/Constants/PoiCategoryNames.cs`):
  `VehicleRentalAliases = ["Vehicle", "Vehicle Rental", "VehicleRental", "Thuê xe", "Thuê phương tiện"]`.
- FE's `commercialCategories` Set currently has (lower-cased): `'vehicle'`,
  `'vehicle rental'`, `'thuê xe'`. Missing: `'vehiclerental'`, `'thuê phương tiện'`.
- Add both missing lower-cased strings to the Set.
- Test: no dedicated unit test file exists for `isCommercialPoiCategory`/`poi-contract.ts`
  today (verified: `CreatePoiPage.tsx` is the only consumer, and its own tests use mocked
  catalogue categories, not this function directly). Add a small test file
  `src/features/admin/create-poi/services/poi-contract.test.ts` covering
  `isCommercialPoiCategory` for: existing aliases still true (`'Hotel'`, `'Vehicle'`),
  the two new aliases true (`'VehicleRental'`, `'vehiclerental'`, `'Thuê phương tiện'`,
  case variations), and a non-commercial category (`'Beach'`) false.
- Verify: `npm run typecheck`; `npx vitest run src/features/admin/create-poi/services/poi-contract.test.ts`.

## Task 2 — P1-TM58-1 (FE part): block adding POI to finished/cancelled itineraries

Files: `src/features/public/pois/components/AddPoiToItinerary.tsx`,
`src/features/public/pois/components/AddPoiToItinerary.test.tsx` (create if absent —
checked: none currently exists for this component).

Background confirmed by reading BE: `Itinerary.status` is one of
`Draft | Active | Completed | Cancelled` (`Capstone_BE_tm82/src/TripMate.Domain/Entities/Itinerary.cs`).
"RouteFinished" in the audit text is `TripSession.CompletionReason`
(`Capstone_BE_tm82/src/TripMate.Domain/Entities/TripSession.cs`), i.e. a finished
navigation session, not a separate itinerary status; a finished route is expected to
surface as the itinerary's own terminal status or as a closed navigation session
(`openNavigationSessionId === null` after completion), both of which the itinerary
listing/detail DTOs already expose via `status` and `openNavigationSessionId`.
`AdjustItineraryItemsCommandHandler.cs` (parallel agent's target) does not yet check
itinerary status — only `CanManage` and navigation-in-progress — confirming this is a
real, currently-open gap on both sides.

Changes:
1. In `loadPage()`, change the `editable` filter from
   `trip.canManage && trip.schedulingRequestId !== null && trip.openNavigationSessionId === null`
   to also exclude terminal itinerary statuses:
   `trip.status !== 'Completed' && trip.status !== 'Cancelled'`.
2. In `addPoi()`, the detail re-check
   `if (!itinerary.canManage || itinerary.isNavigationInProgress || itinerary.schedulingRequestId === null)`
   gains `|| itinerary.status === 'Completed' || itinerary.status === 'Cancelled'`, still
   setting the existing `'Lịch trình này hiện không thể chỉnh sửa.'` message (no new
   copy needed — this message already fits "cannot be managed" in general).
3. No change needed to the catch block's existing `ItineraryHttpError` handling — it
   already renders `failure.message` for any BE-rejected write, which covers the case
   where BE's parallel fix starts returning a specific error after this FE guard ships
   (defense in depth as noted in the spec).

Test additions (`AddPoiToItinerary.test.tsx`, new file, following the existing
`schedulingApi` mocking conventions used elsewhere in this feature, e.g.
`ItineraryTimeline.test.tsx`):
- `listMyItineraries` returning one `Active` itinerary and one `Completed` itinerary
  (both otherwise `canManage: true`, `schedulingRequestId` set, `openNavigationSessionId:
  null`) → only the Active one appears as a `<option>`.
- Same with a `Cancelled` itinerary.
- `getItineraryById` resolving to a `status: 'Completed'` detail with `canManage: true`
  → `addPoi()` shows `'Lịch trình này hiện không thể chỉnh sửa.'` and does not call
  `updateItineraryStops`.

Verify: `npx vitest run src/features/public/pois/components/AddPoiToItinerary.test.tsx`;
also run `src/features/public/pois/components/PoiDetailPage.test.tsx` if it renders this
component, to confirm no regression.

## Task 3 — P1-TM70-1: FE check (no code change)

No file changes. Already verified in Explore phase:
`src/features/public/tours/utils/tourQuery.ts` (`buildBackendTourQuery`,
`parseTourSearchState`, `validateTourFilters`) only forwards/validates date *format*,
never independently computes "available"; `ExploreToursPage.tsx` renders whatever the
BE search response contains. Record in the final report: **"TM-70: không cần sửa FE — FE
chỉ forward tham số ngày cho BE và hiển thị nguyên kết quả BE trả về, không tự lọc theo
ngày quá khứ."**

## Task 4 — P2-TM228-1: AdminNavigation role-correct links

Files: `src/components/navigation/AdminNavigation.tsx`,
`src/features/admin/staff/components/StaffDashboardView.test.tsx` and/or a new/updated
test asserting nav link visibility (check first whether an existing `AdminNavigation`
test file exists — Explore found none directly named `AdminNavigation.test.tsx`; the two
hits were unrelated feature tests importing something coincidentally matching, so this
task adds a first dedicated test file
`src/components/navigation/__tests__/AdminNavigation.test.tsx` if none exists after a
final check in Task execution).

Change: move the "Tour Reviews" and "Active Trips" `<Link>` block (lines ~61-94, nested
inside `{!isStaffUser ? (<>...</>) : null}`) so those two links render under
`{isStaffUser ? (<>...</>) : null}` instead, alongside (or near) the existing
Staff-only "Create POI" link. Reports, Refund Disputes, and Audit Logs remain under the
Administrator-only (`!isStaffUser`) branch — unchanged, since SRS ownership (§B) assigns
those to Administrator governance, not Staff.

Test: render `<AdminNavigation role="Staff" />` → "Tour Reviews" and "Active Trips"
links present, "Statistical Reports"/"Refund Disputes"/"Audit Logs" absent. Render
`<AdminNavigation role="Administrator" />` → inverse (Tour Reviews/Active Trips absent,
the other three present). Also assert existing unaffected behavior (brand link, role
badge text) stays correct for both roles.

Verify: `npx vitest run src/components/navigation/__tests__/AdminNavigation.test.tsx`.

## Task 5 — P2-TM228-2 (FE part): mustChangePassword guard on 3 POI Catalogue pages

Files:
- `app/admin/catalogue/points-of-interest/page.tsx`
- `app/admin/catalogue/points-of-interest/new/page.tsx`
- `app/admin/catalogue/points-of-interest/[id]/edit/page.tsx`
- Their existing test files: `page.test.tsx`, (`new/page.tsx` has no test file found —
  confirm in execution; if absent, add minimal coverage only for the new redirect branch
  to stay in scope), `[id]/edit/page.test.tsx`.

Change (same shape in all three, mirroring `app/admin/(console)/layout.tsx` line 24):
after the existing `if (!session) { return redirect(...) }` block, insert:
```ts
if (session.mustChangePassword) {
  return redirect('/admin/first-password');
}
```
before any role check or rendering. Use the literal path `/admin/first-password` to
match `(console)/layout.tsx` exactly (confirmed: no `ROUTES.admin.firstPassword`
constant exists yet, so the literal string is the existing convention, not a
regression — introducing a new route constant is out of scope for this fix).

Tests to add per file:
- `page.tsx`: sealed session with `mustChangePassword: true` (build via
  `createAdminSessionSeal({ ..., mustChangePassword: true })`, same helper already used
  in `page.test.tsx`) → `redirect` called with `/admin/first-password`;
  `loadPoiManagement` not called.
- `new/page.tsx`: same assertion; `CreatePoiPage` not rendered.
- `[id]/edit/page.tsx`: same assertion; `UpdatePoiPage` not rendered.

Verify: the three pages' `*.test.tsx` files, re-run in full.

## Task 6 — P2-TM39-1: PoiCatalogListView Create/Edit gating

Files: `src/features/admin/catalogue/components/PoiCatalogListView.tsx`,
`src/features/admin/catalogue/components/__tests__/PoiCatalogListView.test.tsx`.

Changes in `PoiCatalogListView.tsx`:
1. Header "Create New POI" action (`actions={...}` prop of `PageHeader`, currently
   unconditional `<Link>`): wrap in `{role === 'Staff' && (...)}`.
2. Empty-state "Create New POI" link (inside the `!hasFilters` empty-state branch):
   wrap in the same `role === 'Staff' &&` condition. (If `role === 'Staff'` is false in
   that branch, nothing renders there — acceptable; Administrator already cannot create
   POIs, so no replacement affordance is owed.)
3. Per-row Edit link: change
   `{(role === 'Staff' || role === 'Administrator') && (<Link ... Edit ... />)}`
   to additionally require `poi.status !== 'Inactive'`:
   `{(role === 'Staff' || role === 'Administrator') && poi.status === 'Active' && (...)}`.
   Preview link and Deactivate button stay exactly as-is (already correctly scoped).

Test updates in `PoiCatalogListView.test.tsx` (existing file, update in place — do not
delete coverage, per AGENTS.md regression-test rule):
- Line ~112 assertion `screen.getAllByRole('link', { name: /Create New POI/i })[0]` in
  the unauthenticated-role default-render test (`render(<PoiCatalogListView />)`, which
  defaults `role` to `'Administrator'` per the component's default prop) must change:
  default render (no `role` prop ⇒ Administrator) should now assert **zero** "Create New
  POI" links, since the default is Administrator and Administrator must not see Create.
  Add a new explicit `render(<PoiCatalogListView role="Staff" />)` assertion (in the
  existing "UC-52 Edit POI affordance" describe block or a new "Create POI role gating"
  describe block) that Staff still sees exactly one "Create New POI" link with the
  correct href, and that Administrator sees none (covering both the header and, when
  reachable, empty-state variants).
- The "UC-52 Edit POI affordance" `it.each(['Staff', 'Administrator'])` test currently
  titled "shows Edit links for %s preserving exact 64-bit string POI IDs on both Active
  and Inactive rows" must be corrected: it should assert Edit renders for the Active row
  (`Marble Mountains`) for both roles, and does **not** render for the Inactive row
  (`Historic Museum`) for either role. Rename the test to reflect the corrected
  behavior, e.g. "shows Edit for Active POIs only (both Staff and Administrator), not
  for Inactive POIs".
- The "renders exact string IDs... unchanged Create/Preview affordances" test (line
  ~101) default-renders with no `role` prop; update its Create-New-POI assertion to
  match the corrected Administrator-default behavior (no Create link) and keep the
  Preview assertion unchanged.

Verify: `npx vitest run src/features/admin/catalogue/components/__tests__/PoiCatalogListView.test.tsx`.

## Final verification (whole batch)

1. `npm run lint`
2. `npm run typecheck`
3. `npm test` (full suite — confirm no unrelated regression from the 6 files touched)
4. `npm run build` (per AGENTS.md pre-PR gate; run even though no PR will be opened this
   session, to give the developer an honest, complete verification record)
5. Report results file-by-file; explicitly flag any pre-existing failure unrelated to
   this batch (do not silently absorb it into this task's results).

No commit / push / PR in this session (explicit instruction from the task brief).
