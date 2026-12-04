# TM-82 Amendment 1 — "Gửi xét duyệt" must not discard unsaved edits (Web)

Status: approved by the developer ("tiếp tục xử lý để hoàn thiện"); implemented on branch
`fix/tm82-submit-draft-saves-edits` (from `origin/develop`). Platform: Web only (Operator tour update screen).
Parent spec: `specs/TM-82-spec.md` (§5.1/§5.3). Backend contract unchanged
(`PUT …/pending-changes/{id}` then `POST …/pending-changes/{id}/submit`).

## 1. Problem
For an Approved/Published tour, "Gửi xét duyệt" calls `handleSubmitDraft`
(`UpdateTourPackageView.tsx`), which only calls `submitDraftVersion`. It neither checks `isDirty` nor
saves, so an operator who edits a field and presses "Gửi xét duyệt" without first pressing
"Lưu bản nháp" submits the previous draft (a copy of the live tour). Staff then sees LIVE = PROPOSED.
The not-yet-approved branch already does it right (`isDirty → handleSaveDirectEdit(true)`).

## 2. Required behaviour
1. Dirty form + "Gửi xét duyệt": run the same `saveDraftVersion` as "Lưu bản nháp"; only if it succeeds, call
   `submitDraftVersion`.
2. Save validation error (`OperatorTourValidationError`) → show the field errors as the save path does; do not submit.
3. Save API error → show the error; do not submit; the form keeps the user's edits.
4. Clean form → submit directly (unchanged).
5. One in-flight guard for the combined save+submit (no double submit, no gap between the two calls).
6. Submit fails after a successful save → show the submit error; saved draft remains, retry is possible.
7. Reuse existing copy (`UPDATE_SUCCESS`, `SUBMIT_SUCCESS`, `SYSTEM_FAILURE`); no new strings.

## 3. Acceptance criteria (tests first, `UpdateTourPackageView.test.tsx`)
1. Dirty + click → `saveDraftVersion` then `submitDraftVersion` (order asserted). Fails on current code.
2. Dirty + save returns ERROR → submit not called, error shown.
3. Dirty + save throws `OperatorTourValidationError` → submit not called.
4. Clean form → only submit (existing test).
5. Dirty, save OK, submit ERROR → error shown, save called once.
6. Double click while in flight → one save and one submit.

Gate: `npm run lint && npm run typecheck && npm test && npm run build`.

## 4. Out of scope
- Menu/breadcrumb links to non-existent routes (404 prefetch noise: `/admin/tours?_rsc=…`) — separate ticket.
- "No changes detected" notice on the Staff review screen when LIVE equals PROPOSED — needs a product decision.
