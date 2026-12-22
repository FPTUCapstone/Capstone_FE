# Plan — multi-day 422 shortcuts (QA-10) and end-point search hint (QA-08)

Spec: `specs/qa-2112-fe-multiday-422-spec.md` (approved 2026-12-22).
Branch: `fix/qa-2112-fe-multiday-422` (from `origin/develop`).
Rules: one task at a time, test first and watched failing, then minimal code, then the touched test files green, review between tasks. Test runs use `npx vitest run --maxWorkers=2 --testTimeout=30000 <files>` (the machine times out at the default).
Nothing is committed, pushed or opened as a PR before the developer says so.

## Files

| File | Tasks |
|---|---|
| `src/features/scheduling/components/CreateSchedulingRequestForm.tsx` | T1, T2 |
| `src/features/scheduling/components/PlacePickerDialog.tsx` | T2 |
| `src/features/scheduling/__tests__/CreateSchedulingRequestForm.multiDay.test.tsx` | T1 |
| `src/features/scheduling/__tests__/CreateSchedulingRequestForm.test.tsx` | T2 |
| `src/features/scheduling/__tests__/PlacePickerDialog.test.tsx` | T2 |

## T0 — Baseline

- Branch is clean and cut from `origin/develop`; the spec and this plan are the only untracked files.
- Run `npm run lint` and `npm run typecheck`; run the three test files above once. Write down any failure that is already there.
- Done when: the baseline is recorded (failures on a clean branch are not mine).

## T1 — QA-10: shortcut buttons on the multi-day 422 banner

Design:
- `feedback.source` gets a new value `'trip-infeasible'`, and `feedback` gets an optional `dayNo?: number`. In the multi-day failure branch (~line 924) set both only when `tripResult.status === 422` and the code is `planning.constraints_infeasible` or missing. Every other failure is set as today.
- Render the buttons as children of `FeedbackAlert` next to the existing "Hoàn tác" button, each only when it applies:
  - "Tăng ngân sách": when `hasValidBudget`. Handler: `setOptionalOpen(true)`, then `focusField('budget-input')`.
  - "Bỏ bớt điểm muốn ghé": when `mandatoryPois.length > 0`. Handler: `setOptionalOpen(true)`, then `focusField('mandatory-pois')`. The "Địa điểm muốn ghé" block gets `id="mandatory-pois"` and `tabIndex={-1}`.
  - "Chỉnh giờ Ngày N": when `feedback.dayNo` is an integer in `1…dayCount`. Handler: `focusField('trip-day-N-start')`.
- The optional block mounts on the next render, so the focus must wait for it. `focusField` already waits one animation frame; the first test proves this works in jsdom. If it does not, keep a small `pendingFocusId` ref that an effect on `optionalOpen` consumes (decided by the test, not by guessing).
- No value is changed, no new request is sent. `useMultiDayTripSubmit` and `schedulingApi` are untouched (they already return `status`, `code`, `dayNo`).

Tests first (in the existing describe style of `CreateSchedulingRequestForm.multiDay.test.tsx`, reusing its multi-day draft helpers and the 422 mock used by the Ngày 2 test):
1. 422 with budget set and a chosen place shows both buttons; "Tăng ngân sách" opens "Tùy chọn thêm" and the budget input has focus.
2. "Bỏ bớt điểm muốn ghé" opens the section when closed and focuses the places block.
3. 422 with `dayNo: 2` on a 3-day trip shows "Chỉnh giờ Ngày 2", and it focuses `Giờ bắt đầu Ngày 2`.
4. `dayNo: 5` on a 3-day trip shows no day button.
5. No budget and no chosen places: no shortcut buttons.
6. 422 with code `trip.lodging_unavailable`: no shortcut buttons.
7. After the shortcut banner is shown, a validation failure replaces it (no stale buttons).
8. The existing "NEVER calls preview or opens InfeasibleScheduleDialog" test stays green unchanged.

Done when: the new tests were seen failing for the right reason, then pass; the form test files pass; lint and typecheck are clean. Review gate before T2.

## T2 — QA-08: hint when the end-point search finds nothing

Design:
- `PlacePickerDialog` gets `emptyHint?: string`. In the "Không có địa điểm phù hợp." branch (~line 1349) render the hint as a second paragraph only when `emptyHint` is set and `query.trim() !== ''`. Not rendered for `placesError`, while searching, or when there are results.
- The form passes `emptyHint="Điểm kết thúc cần là địa điểm có trong TripMate. Địa chỉ tự do hiện chỉ hỗ trợ ở Điểm xuất phát."` only when `pickerTarget === 'end'`.

Tests first:
1. `PlacePickerDialog.test.tsx`: with `emptyHint`, a typed search with no result shows the hint; with results, an empty box, or a search error it does not; without the prop it never shows.
2. `CreateSchedulingRequestForm.test.tsx`: opening the end-point picker and searching with no result shows the hint; the start picker with no result does not.

Done when: tests seen failing, then pass; touched files green; lint and typecheck clean. Review gate before T3.

## T3 — Final verification and review

- `npm run lint && npm run typecheck && npm run build`.
- Full `npx vitest run --maxWorkers=3 --testTimeout=30000` (JSON report to the scratchpad). Compare failures with the known flaky files (`preTrip`, weather, TourBooking*); rerun any failing file alone before calling it flaky.
- Review the whole diff against the spec: no unused export, no scope creep, `useMultiDayTripSubmit` untouched.
- Report what was and was not verified (no run on the live app: the focus after opening the section and the hint inside the picker were checked in jsdom only).
- Then ask: open a PR, keep the branch, merge or discard. No commit or push before that answer.

## Risks

- **Conflict with PR #362** in `CreateSchedulingRequestForm.tsx` (different regions: feedback source union, time pickers). If #362 merges first: merge `develop` into this branch, rerun the T1 tests (the day start field keeps its `trip-day-N-start` id in #362).
- **Focus timing** after `setOptionalOpen(true)`: covered by tests 1–2 of T1, with the ref/effect fallback described above.
- **Wording** of the hint is fixed by decision D2; changing it later needs only the one prop string in the form.
- Real-device behaviour (scrolling to a field inside a collapsed card, mobile keyboard) is not covered by jsdom.
