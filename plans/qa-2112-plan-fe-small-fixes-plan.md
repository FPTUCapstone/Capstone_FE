# QA 2026-12-21 `/plan` — small FE fixes (plan)

Spec: `specs/qa-2112-plan-fe-small-fixes-spec.md` (approved with D1–D4). Branch: `fix/qa-2112-fe-small`.
Rules for every task: write the failing test first, watch it fail for the right reason, write the minimal code, watch it pass, then review the task against the spec before the next one. A Critical finding blocks the next task. No commit, push or PR until the developer chooses (merge / PR / keep / discard).

Test command per task: `npx vitest run <file>`. Paths are relative to `Capstone_FE/`.

## T0 — Baseline check (before more code)

The branch was cut from a clean `develop` but checks were not run first. Run `npm run lint`, `npm run typecheck` and `npm test` on the current branch (only QA-01 night rule and QA-09 changed). If anything fails, compare with `develop` in a throwaway `git worktree` and report which failures already exist there. Do not start T1 on a red baseline that this branch caused.

## T1 — QA-01 UV rule (extends the night rule already coded)

- Test first, `src/features/scheduling/__tests__/itineraryPresentation.test.ts`: new helper `advisesSunscreen(startIso, maxUvIndex)` returns `false` for a night start; `false` when `maxUvIndex < 3`; `true` for a daytime start with `maxUvIndex >= 3`; `true` for a daytime start with `null` (tips unknown). Add one render test in `ViewSuggestedItineraryPage.weather.test.tsx` that the note has no "kem chống nắng" when the weather tips carry `maxUvIndex: 1`, and has it with `maxUvIndex: 7`.
- Code: add `advisesSunscreen` in `src/features/scheduling/utils/itineraryPresentation.ts` (uses `startsOutsideDaylight`). In `src/features/scheduling/components/ViewSuggestedItineraryPage.tsx` (~line 1895) call it with `itinerary.validFrom` and `weatherTips?.summary.maxUvIndex ?? null` (`weatherTips` is declared at line 448).
- Done when: AC 1 holds; the existing `ItineraryWeatherTipsCard` tests still pass.

## T2 — QA-16 stay duration inline validation

- Test first: unit test for `stayMinutesError(raw: string): string | null` (valid `15`, `600`, ` 45 `; errors for `14`, `601`, `30.5`, `-10`, `` and `abc`, all with "Thời gian dừng mỗi điểm phải từ 15 đến 600 phút."). Component test in `ViewSuggestedItineraryPage.test.tsx`: typing `14` shows the message and disables "Xếp lại lịch" before any click; typing `45` clears it and enables the button.
- Code: add `MIN_STAY_MINUTES = 15`, `MAX_STAY_MINUTES = 600` and `stayMinutesError` in `src/features/scheduling/utils/itineraryPresentation.ts`. In `ViewSuggestedItineraryPage.tsx` derive a live error from `stayDrafts` (first invalid draft that differs from the saved value), pass `stayValidationError ?? liveError` to `ItineraryTimeline`, and pass `hasStayChanges && !liveError` so the button is disabled. `handleRescheduleStays` reuses `stayMinutesError` instead of its two inline checks.
- Done when: AC 3 holds; `ItineraryTimeline.tsx` needs no change (it already takes `hasStayChanges` and `stayValidationError`).

## T3 — QA-20 breadcrumb id

- Test first, `ViewSuggestedItineraryPage.test.tsx`: render at `/itinerary/1892` with a loaded itinerary whose `itineraryId` is `1894`; the breadcrumb reads "Lịch trình #1894".
- Code: in `ViewSuggestedItineraryPage.tsx` (~line 1056) use `itinerary?.itineraryId ?? itineraryId`.
- Done when: AC 4 holds.

## T4 — QA-22 postal code in suggestion lists

- Test first: `src/lib/__tests__/address.test.ts` (move the existing `withoutPostcode` cases; keep house numbers). `ItinerarySuggestionsDialog.test.tsx`: a suggestion with address `"12 Bạch Đằng, Hải Châu, Đà Nẵng, 550000, Việt Nam"` renders without `550000`. A test for `ItineraryStays` (in the existing stays test file) with the same check on `item.address`.
- Code: create `src/lib/address.ts` with `withoutPostcode`; `itineraryPresentation.ts` re-exports it so current imports and tests keep working; use it in `ItinerarySuggestionsDialog.tsx` (line ~257) and `src/features/stays/TravelerStays.tsx` (`ItineraryStays`, line ~1400). The stay detail page address at line ~665 is not in the approved scope and is left alone.
- Done when: AC 5 holds.

## T5 — QA-05a next-day window from opening hours

- Test first: unit test for a pure `tomorrowWindowOf(chosenPois, durationMinutes)` in `src/features/scheduling/utils/travelFeasibility.ts`: no hours → `08:00` + duration; one place `todayOpenTime: "18:00:00"` → `18:00`; several places → the latest open time; places with `isClosedToday` or a null open time are ignored; the end is capped at `23:59` and the duration is never below 60 minutes; start `17:00` with 16 hours gives end `23:59`, not a wrap to the next morning. Form test in `CreateSchedulingRequestForm.test.tsx`: with a chosen night-market place (open `17:00`) and a window of `23:00–00:00` the button reads "Tạo lịch cho ngày kế tiếp (17:00 – …)".
- Code: add `tomorrowWindowOf` and use it in `computeTomorrowSchedule` (`CreateSchedulingRequestForm.tsx`, line ~836) with the chosen places (mandatory places plus the exploration place when it has hours). `executeSubmit` already takes `startTime` and `endTime` overrides, so the button handler needs no new path.
- Done when: AC 6 holds. The summary notes that `todayOpenTime` is today's hours.

## T6 — QA-05b every "drop places" option in both dialogs

- Test first: `travelFeasibility.test.ts`: `veryLatePlanOf` returns `dropOptions` with every `DropPlaces` option's ids, in order, without duplicates. `InfeasibleScheduleDialog` test: two `DropPlaces` options render two drop buttons, and each calls `onDrop` with its own ids. `LatePlanConfirmDialog` test (new file or `batchDRegression.test.tsx`): same for two options.
- Code: replace `droppedPoiIds: number[]` in `VeryLatePlan` with `dropOptions: number[][]`. `LatePlanConfirmDialog.tsx` renders one button per option with its names and calls `onDrop(ids)`; the form's `handleDropLatePois` (line ~1096) already accepts a set of ids. `InfeasibleScheduleDialog.tsx` (lines ~78–112) builds one drop button per distinct `DropPlaces` option, keeping the existing fallbacks (blocked places, then the last chosen place) only when the server returned no `DropPlaces` option. Keep the existing "clears the whole area" wording rule per option.
- Done when: AC 7 holds and the F03 path (Bà Nà + VinWonders) shows both options in `LatePlanConfirmDialog`.

## T7 — Final verification and review

- Run `npm run lint && npm run typecheck && npm run build` and the full `npm test`; report any failure by name, including failures that also exist on `develop`.
- Review the whole diff against the spec (scope creep, leftover `startsInTheEvening`, unused exports).
- Report what was verified, what was not (no run on the live app), and ask: merge, open a PR, keep the branch, or discard.

## Risks

- `todayOpenTime` is today's opening time; tomorrow's can differ. Accepted in D1.
- Changing `VeryLatePlan` touches `CreateSchedulingRequestForm.tsx` and its tests; T6 updates every use, and `typecheck` must be green before T7.
- `InfeasibleScheduleDialog` and its tests are large; T6 keeps the existing single-option behaviour when only one option exists.
