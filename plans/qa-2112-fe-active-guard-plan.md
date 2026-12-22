# Plan — QA-11: guard for accepted (Active) itineraries

Spec: `specs/qa-2112-fe-active-guard-spec.md` (approved 2026-12-22).
Branch: `fix/qa-2112-fe-active-guard` (from `origin/develop`).
Rules: one task at a time, test first and watched failing (for behaviour that changes), minimal code, touched test files green, review between tasks. Test runs: `npx vitest run --maxWorkers=2 --testTimeout=30000 <files>`. File edits use node scripts or the editor tools (no Python on this machine).
Nothing is committed, pushed or opened as a PR before the developer says so.

## Files

| File | Tasks |
|---|---|
| `src/features/scheduling/utils/itineraryAcceptedCopy.ts` (new) | T1 |
| `src/features/scheduling/components/ViewSuggestedItineraryPage.tsx` | T1 (imports the copy only) |
| `src/features/scheduling/__tests__/ViewSuggestedItineraryPage.acceptedEdit.test.tsx` | T2 |
| `src/features/public/pois/components/AddPoiToItinerary.tsx` + `.test.tsx` | T3 |
| `src/features/public/pois/components/useQuickAddItinerary.ts`, `PoiItineraryBar.tsx` + `useQuickAddItinerary.test.tsx` | T4 |

## T0 — Baseline

- Branch is clean from `origin/develop`; the spec and this plan are the only untracked files.
- `npm run lint`, `npm run typecheck`; run the test files listed above once and write down any failure that is already there.
- Done when: the baseline is recorded.

## T1 — Shared copy (no behaviour change)

- New `itineraryAcceptedCopy.ts` exporting three strings: `ACCEPTED_EDIT_TITLE` = "Sửa lịch đã chốt?", `ACCEPTED_EDIT_WARNING` = "Lịch trình này đã được chấp nhận. Lưu thay đổi thì lịch trở về bản nháp và bạn cần chấp nhận lại." (the exact current text) and `DRAFT_AGAIN_AFTER_SAVE` = "Lịch trình đã về bản nháp, hãy mở để chấp nhận lại."
- `ViewSuggestedItineraryPage.tsx` imports the first two instead of the inline text (the dialog, nothing else).
- Test: none new on purpose; the existing `acceptedEdit.test.tsx` already asserts the exact warning text and must stay green. This is a rename of where a string lives.
- Done when: that file, lint and typecheck are green and the page diff is only the import and two replaced strings. Review gate.

## T2 — Detail page: every save path asks first (tests)

These are characterization tests: they are expected to pass on the code that is already there. They prove the report's item 1 is covered and stop it from regressing.

- In `acceptedEdit.test.tsx`, reusing its `accepted` / `draftVersion` fixtures and `renderLoaded`, add one test per path, each on an Active itinerary: the action opens the "Sửa lịch đã chốt?" dialog, `updateItineraryStops` has not been called, Cancel keeps it uncalled, Confirm calls it once.
  1. Reorder ("Chỉnh sửa thứ tự" → move → "Lưu thứ tự mới").
  2. Add a restaurant ("＋ Thêm quán ăn" → a suggestion; `getItinerarySuggestions` mocked as in `review2.test.tsx`).
  3. Replace a place ("Thay địa điểm" → a suggestion).
  4. Remove a place (remove → pick a reason).
  5. Change a stay (edit the minutes → "Xếp lại lịch").
  6. Accept a fill suggestion ("Thêm vào lịch trình" on the spare-time banner), if the fixture can show the banner; otherwise cover it through `applyStops` with the dismiss-fill-stop control and say so.
- Each flow is driven the way `ViewSuggestedItineraryPage.review2.test.tsx` already does (lines ~270-380, ~672); copy their mocks, do not invent new ones.
- Check the tests are real: temporarily make `confirmIfAccepted` call `run()` straight away, run the new tests and see every one fail, then put it back. Report this.
- If any path turns out unguarded, add the guard for that path in this task (test first).
- Done when: the new tests pass with the guard and fail without it; lint and typecheck clean. Review gate.

## T3 — `AddPoiToItinerary`: ask before saving into an Active itinerary

Design:
- `addPoi(confirmed = false)`. It still fetches the itinerary and runs its current checks (editable, already has the place, 20 stops). Then, if `itinerary.status === 'Active'` and not `confirmed`, it stores `pendingActive = true` and returns without saving. The dialog's Confirm calls `addPoi(true)` (a second fetch, so the check uses fresh data and `requireCurrentVersion` still protects the save); Cancel clears `pendingActive`.
- The dialog is `ConfirmationDialog` (`@/components/ui`) with the shared title and warning, confirm label "Lưu thay đổi", rendered through `createPortal` into `document.body`, because the compact version sits inside cards that may be transformed and a fixed dialog would be positioned against them. React events still bubble through the portal to the compact wrapper, which already stops them from reaching the card.
- After a save into an Active itinerary: "Đã thêm địa điểm. Lịch trình đã về bản nháp, hãy mở để chấp nhận lại." and the existing link "Xem lịch trình đã cập nhật". A Draft keeps "Đã thêm địa điểm.".

Tests first (in `AddPoiToItinerary.test.tsx`):
1. Active: "Lưu địa điểm" shows the dialog with the warning and does not call `updateItineraryStops`.
2. Cancel: still not called, the select stays usable.
3. Confirm: called once with `(id, [..., { poiId }], { accessToken, requireCurrentVersion: true })`, and the draft message plus link are shown.
4. Draft: saves with no dialog and the old message.
5. Active that already has the place: the existing "đã có" error, no dialog.
- The existing test "still allows saving an Active, manageable itinerary (no regression)" now has to confirm first; update it to do so (intended change, said in the PR).

Done when: the new tests were seen failing, then pass; the whole `public/pois` folder passes (the `PoiDetailPage` test uses a detail with no status, so it still saves directly); lint and typecheck clean. Review gate.

## T4 — Quick add: the same question and message

Design:
- In `addStopToItinerary(itineraryId, poi, knownTitle, confirmed = false)`, after the duplicate and 20-stop checks and before the save: if `itinerary.status === 'Active'` and not `confirmed`, set `pendingActiveAdd = { itineraryId, poi, title }`, clear `busyPoiId` and return.
- The hook exposes `pendingActiveAdd`, `confirmActiveAdd()` (calls `addStopToItinerary(..., true)`) and `cancelActiveAdd()`. `QuickAddItineraryController` gets those three members; `PoiItineraryBar` draws the `ConfirmationDialog` (shared copy) when `pendingActiveAdd` is set. The bar is mounted on the explore page whenever the traveler is signed in, so the cards, the drawer and the bar all share it.
- After a save into an Active itinerary the `added` message becomes "Đã thêm “X”. Lịch trình đã về bản nháp, hãy mở để chấp nhận lại."; the bar's existing "Xem lịch trình →" is the link. The quick add already moves to the saved version, so the next adds do not ask again.
- `PoiCard`, `PoiDetailDrawer` and other consumers are not changed.

Tests first (in `useQuickAddItinerary.test.tsx`, same style as its first test):
1. Active itinerary chosen from the picker: the dialog appears, nothing saved.
2. Cancel: nothing saved and no active-itinerary message about a save.
3. Confirm: saved once, the message says draft again, "Xem lịch trình →" is there.
4. Draft itinerary: no dialog, as today.
5. A second add after the first confirmed one does not ask again.

Done when: tests seen failing, then pass; the explore-page tests (`ExplorePoisPage`, `PoiCard`, `PoiDetailDrawer`) still pass; lint and typecheck clean. Review gate.

## T5 — Final verification and review

- `npm run lint && npm run typecheck && npm run build`.
- Full run: `npx vitest run --maxWorkers=3 --testTimeout=30000 --exclude "tests/*.test.cjs" --exclude src/lib/__tests__/useVerificationEmailCooldown.test.ts` (JSON report in the scratchpad) and `node --test tests/*.test.cjs`. Rerun any failing file alone before calling it flaky.
- Review the whole diff against the spec: no unused export, no change to the detail page apart from the import, no change to `schedulingApi` or the list.
- Report what was and was not verified (nothing run on the live site; the modal inside transformed cards and focus return were checked in jsdom only).
- Then ask: open a PR, keep the branch, merge or discard. No commit or push before that answer.

## Risks

- **Portal and focus.** `ConfirmationDialog` traps focus and restores it to the previously focused element; the compact add button may disappear after saving. Checked in tests; a real browser pass is still advisable.
- **Two fetches in `AddPoiToItinerary` and the quick add** (one before the dialog, one after Confirm). Cheap, and it keeps the status fresh; the save itself is still protected by `requireCurrentVersion`.
- **Hook API grows** (three members). Only `PoiItineraryBar` and the hook's own test use it; the other consumers take the controller object and ignore the new members.
- **Merge conflicts** are unlikely: none of the touched files is in an open PR (#366 only edits the plan form and the place picker of the scheduling feature).
- **Not covered:** how the list looks after a save (decision Q3 = A); the report's `#1875` observation was not reproduced on the live site.
