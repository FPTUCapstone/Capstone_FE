# QA 2026-12-21 `/plan` — small FE fixes, round 2 (plan)

Spec: `specs/qa-2112-plan-fe-small-fixes-2-spec.md` (approved, D1–D3). Branch: `fix/qa-2112-fe-small-2`, cut from `origin/develop` (67e14d7a).
Rules for every task: write the failing test first, watch it fail for the right reason, write the minimal code, watch it pass, then review the task against the spec before the next one. A Critical finding blocks the next task. No commit, push or PR until the developer chooses (merge / PR / keep / discard).

Test command per task: `npx vitest run <file>`. Paths are relative to `Capstone_FE/`.

## T0 — Baseline on the new branch

Run `npm run lint`, `npm run typecheck` and the scheduling test folder (`npx vitest run src/features/scheduling`) on the clean branch, before any code. Anything red here is not caused by this work; record it by name and compare at the end. (Local `node_modules` has `pdfjs-dist` installed with `--no-save`; do not run another `npm install --no-save` without `@rollup/rollup-win32-x64-msvc@4.63.1`.)

## T1 — QA-19a: validation banner clears itself

- Test first, `src/features/scheduling/__tests__/CreateSchedulingRequestForm.multiDay.test.tsx` (3 days, invalid Day 2 hours): submit shows "Thông tin chưa hợp lệ"; pressing "Áp dụng giờ Ngày 1 cho tất cả các ngày" removes it. A second test: fixing the invalid field by typing a valid time removes it. A third: a day-limit notice (`source: 'day-limit'`, from going 3 → 1 days with 7 places) is not removed by the same action.
- Code, `CreateSchedulingRequestForm.tsx`: add `'validation'` to the `source` union of `feedback`; the submit-failure feedback (~line 874) sets `source: 'validation'`; one `useEffect` on `[validationErrors, feedback]` sets `feedback` to `null` when `feedback?.source === 'validation'` and no value of `validationErrors` is non-empty. No change to `handleApplyDay1HoursToAll`.
- Done when: AC 1 holds.

## T2 — QA-19b: back to 1 day keeps Day 1's hours

- Test first, same multi-day test file: 4 days, Day 1 = 10:00–13:00, switch 4 → 2 → 1: "Giờ xuất phát" is 10:00 and "Giờ kết thúc" is 13:00. With Day 1 = `25:00`–`13:00` (invalid) the one-day window stays 08:00–16:00. Switching 1 → 3 leaves the one-day window untouched.
- Code, `handleSelectDayCount` (~line 493): when `prevDayCount >= 2 && nextDayCount === 1`, take `tripDayHours[0]`; if `validateTripDayWindow(...)` has `minutes !== null`, call `setStartTime` / `setEndTime` with it.
- Done when: AC 2 holds.

## T3 — QA-12: `mandatory` picker uses and shows the radius

- Test first: `PlacePickerDialog.test.tsx`: with `radiusKm={2}`, `near` and `radiusCenterLabel="khu vực khám phá"`, the header reads "Tìm trong 2 km quanh khu vực khám phá"; without the prop it still reads "… quanh điểm xuất phát". `CreateSchedulingRequestForm.test.tsx` (mocks `searchSelectablePois` / `searchSelectablePoisPage` as in round 1): radius slider at 2, exploration area chosen, open "Thêm địa điểm muốn ghé" → the search call has `radiusKm: 2` and `near` = the exploration area; opening the exploration picker still calls with `radiusKm: 100`; with no exploration area and no start point the `mandatory` picker is not limited (no `near`, `radiusKm` ignored by the API helper).
- Code: `PlacePickerDialog.tsx` gets an optional `radiusCenterLabel?: string` (default `'điểm xuất phát'`) used at line ~1285. `CreateSchedulingRequestForm.tsx` (~line 2210): `radiusKm` is `100` for `exploration` with a start point, `searchRadiusKm` for `mandatory`, `null` otherwise; `radiusCenterLabel` is `'khu vực khám phá'` for `mandatory` when `explorationPoi` is set. `lodging` and `start` are unchanged.
- Done when: AC 3 holds. Check `maps.test.tsx` and `CreateSchedulingRequestForm.multiDay.test.tsx` still pass (they also mock the search).

## T4 — QA-07: filter pills wrap

- Test first, `MyItinerariesPage.test.tsx`: the group labelled "Lọc lịch trình theo trạng thái" has the class `flex-wrap` and not `overflow-x-auto` (jsdom has no layout, so the class is the observable fact).
- Code, `MyItinerariesPage.tsx` (~line 212): `flex flex-wrap items-center gap-2`, dropping `flex-nowrap`, `overflow-x-auto` and the scrollbar-hiding classes.
- Done when: AC 4 holds. After the build, an eyeball check at 375 px is not possible without deploying; this is reported as not run on the live app.

## T5 — Time text helpers (TM-4, TM-5)

- Test first, new `src/features/scheduling/__tests__/timeInput.test.ts`: `formatTimeTyping`: `''`→`''`, `'0'`→`'0'`, `'08'`→`'08'`, `'080'`→`'08:0'`, `'0800'`→`'08:00'`, `'2359'`→`'23:59'`, `'130'`→`'13:0'`, `'08:00'` unchanged, `'25:00'` unchanged, `'25'` unchanged, **`'830'` unchanged (not `'83:0'`), `'8300'`, `'250'`, `'2500'` and `'240'` unchanged**, letters dropped, longer than 5 characters cut; typing `830` one digit at a time (`8`, `83`, `830`) never produces a colon, and `completeTime` then makes it `08:30`. `completeTime`: `'8'`→`'08:00'`, `'08'`→`'08:00'`, `'830'`→`'08:30'`, `'0830'`→`'08:30'`, `'8:30'`→`'08:30'`, `'8:3'` unchanged, `'25'` unchanged, `'2560'` unchanged, `''` unchanged.
- Code: new `src/features/scheduling/utils/timeInput.ts` with the two pure functions.
- Done when: the helper tests pass (no UI yet).

## T6 — Extract `TimeInputField` (TM-1, TM-3, TM-4, TM-5)

- Test first, new `src/features/scheduling/__tests__/TimeInputField.test.tsx` (controlled component, tiny wrapper in the test): typing `0800` calls `onChange('08:00')`; typing `25:00` calls `onChange('25:00')`; blur with `830` calls `onChange('08:30')`; the clock button "Mở bảng chọn thời gian …" calls `onOpen`; with `isOpen` the region shows the hour and minute lists and the quick times, and choosing hour `09` then minute `30` calls `onChange('09:30')`; `align="left"` puts `left-0` on the popover. The existing picker tests in `CreateSchedulingRequestForm.test.tsx` (~line 1400) must stay green unchanged.
- Code: move `TimeInputField`, `HOURS_24` and `MINUTE_STEPS` out of `CreateSchedulingRequestForm.tsx` into `components/TimeInputField.tsx` (named export), add props `align?: 'left' | 'right'`, `disabled?`, `compact?` (smaller label for the day rows), the clock button, and the format/complete helpers on `onChange`/`onBlur`. The form keeps owning the open state, refs and the outside-click effect, and imports the component. Quick-time lists stay in the form and are passed in.
- Done when: AC 7, AC 8 hold for the one-day form.

## T7 — Multi-day editor uses the picker (TM-2)

- Test first, `TripDayHoursEditor.test.tsx`: the existing two tests still pass; new: opening Day 2's start picker and choosing hour `09` and minute `30` calls `onChangeDay(1, { startTime: '09:30', endTime: '18:00' })`; opening another field closes the first; Escape closes; typing `0830` in Day 1's end field calls `onChangeDay(0, ...)` with `'08:30'`; the start field's picker has `left-0`, the end field's has `right-0`; with `disabled` the clock buttons are disabled. In `CreateSchedulingRequestForm.multiDay.test.tsx` the existing `fireEvent.change(... '25:00')` tests stay green.
- Code: `TripDayHoursEditor.tsx` keeps one `openField` state (`'<dayIndex>-start' | '<dayIndex>-end' | null`), one container ref, and a `mousedown`/`Escape` effect like the form's; it renders `TimeInputField` for each field with `compact`, quick-time lists exported from a small shared constants module (move `QUICK_DEPARTURE_TIMES` and `QUICK_END_TIMES` next to the component so both files import them).
- Done when: AC 6 and AC 9 hold.

## T8 — Final verification and review

- Run `npm run lint && npm run typecheck && npm run build` and the full `npm test` (3 workers, 30 s timeout) with a JSON reporter; rerun failing files alone and compare with the known list (see spec AC 5). Report every failure by name, including those that also fail on `develop`.
- Review the whole diff against the spec (scope creep, unused props or imports).
- Report what was verified and what was not (no run on the live app), then ask: merge, open a PR, keep the branch, or discard.

## Risks

- QA-12 changes which POIs the `mandatory` picker returns. Places already chosen stay chosen; moving the slider down afterwards does not drop them (out of scope).
- `CreateSchedulingRequestForm.tsx` is also edited by PR #359. The changes are in different places; if #359 merges first, rebase this branch and rerun T1–T3 tests.
- T1 adds an effect that sets state; it must not clear the banner during the same render in which `validate()` sets it. The test with an invalid field covers that.
- The multi-day picker sits in a half-width column; at 375 px it must not run off the screen or be clipped by a parent with `overflow-hidden`. The `align` prop handles the edge; clipping can only be seen in a browser, so T8 reports it as not checked on the live app unless a preview is available.
- Moving `TimeInputField` touches a 2,600-line file; T6 changes nothing but the move and the added props, and runs the whole form test file before and after.
