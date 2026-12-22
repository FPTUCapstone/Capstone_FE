# QA-11 — guard for accepted (Active) itineraries, and what the list shows after a save

Source: `tripmate-plan-qa-master-2026-12-21.md` (QA-11 = U01 + NEW-05), checked against `origin/develop` of FE (abe1e35a) and BE (f240bd5b) on 2026-12-22.
Branch: `fix/qa-2112-fe-active-guard`, cut from `origin/develop`.
Scope: Web (FE) only. No BE, DB or Mobile change.
Status: **spec approved by the developer on 2026-12-22 (Q1 = A, Q2 = A, Q3 = A). Plan pending approval.**

## 1. What the report says

1. On `#1875` the buttons "Chỉnh sửa thứ tự", "+ Thêm quán ăn", "Thay địa điểm" and the stay-duration edit "open silently, without a warning".
2. After saving an edit of an Active itinerary (`#1913` Active → `#1914 v3 Draft`) the Active one is gone from the "Đã chốt" filter of `/itineraries` until the traveler accepts again.
3. Expected: one consistent warning before saving for every action that changes an accepted itinerary; keep the last Active version visible, or offer "accept now" right after saving.

## 2. What the code check found

### 2.1 The detail page already guards every save (FE)

The guard `confirmIfAccepted` ("Sửa lịch đã chốt? …", `ViewSuggestedItineraryPage.tsx` ~line 658) was merged on 2026-12-20 20:09 (PR #348, commit 2914d3bc), before the QA report of 2026-12-21. Every save of stops on that page goes through it:

| Action | Path | Guarded |
|---|---|---|
| Reorder, add a restaurant, replace a place, change a leg's transport, change a stay, accept/dismiss a fill suggestion | `applyStops` → `confirmIfAccepted` | yes |
| Remove a place (with its reason) | `removeWithReason` → `confirmIfAccepted` | yes |
| Regenerate | the dialog itself says "Lịch trình này đã được chấp nhận. Tạo lại thì lịch trở về bản nháp…" | yes |
| Undo | only offered after an edit, when the itinerary is already a draft | not needed |
| Accept | not a change | not needed |

The guard asks **when saving**, not when an editor opens, so "opens silently" in the report is how it behaves by design (decision Q2 = A: keep it). Right after a save the page also shows "Đã lưu. Lịch đang là bản nháp, hãy chấp nhận lại." with a "Chấp nhận lịch trình" button, which is the "accept now" the report asks for (`acceptedEdit.test.tsx`).

Only one path (change a leg's transport) has a test that an Active itinerary asks first. The other paths rely on the shared function but nothing proves it.

I have not reproduced the report's `#1875` observation on the live site; most likely the report was taken before the guard was deployed, or only looked at opening the editors. This is a guess until someone repeats it on production.

### 2.2 Two other places edit an Active itinerary without any warning (FE) — the real gap

`updateItineraryStops` is also called from outside the detail page:

- `AddPoiToItinerary.tsx` ("Thêm vào lịch trình" on a place's page and in compact cards).
- `useQuickAddItinerary.ts` (quick add on the explore cards, the place drawer and `PoiItineraryBar`).

Both list every itinerary that is not Completed/Cancelled, so Active ones are offered. Saving a place into an Active itinerary creates a Draft version (see 2.3), and the only message is "Đã thêm địa điểm." — no warning before, no word afterwards that the plan is a draft again and must be accepted again.

### 2.3 Why the Active itinerary disappears from "Đã chốt" (BE)

- Saving an edit never changes the old version. `CreateAdjustedVersionAsync` creates a **new itinerary row** with `Version + 1` and status `Draft` (`Itinerary.CreateCspGenerated`). The old row stays `Active` in the database.
- `GET /itineraries` (`ListMyItinerariesQueryHandler`) returns only the **current version** of each scheduling request (the highest `Version`). It has no status filter; the "Đã chốt / Bản nháp / Được chia sẻ" filter runs in the browser on that one row (`filterTrips`, `isConfirmedTrip` = Active or Accepted).
- So after a save the current row is the Draft, and the plan moves from "Đã chốt" to "Bản nháp". It is not lost and not a filter bug: it is the designed meaning of "saving turns the plan back into a draft". Accepting again makes the newest version Active.
- The list row of such a draft carries nothing that says "accepted before", so the list cannot label it "cần chấp nhận lại" (this would need a BE field; decision Q3 = A: not now).

## 3. Decisions (developer, 2026-12-22)

- **D1 (Q1 = A).** Before saving a place into an Active itinerary from `AddPoiToItinerary` and from the quick add, ask first with the same wording as the detail page. After the save, say the plan is a draft again and needs accepting, with a way to open it.
- **D2 (Q2 = A).** Keep the guard at save time on the detail page; add tests so every save path is proven to ask first. No new text on the page.
- **D3 (Q3 = A).** Keep the BE versioning and the list as they are. No list change, no BE change.

My own calls inside these decisions (open to correction):
- **"Active" means `status === 'Active'`**, like the detail page. The BE has only Draft/Active/Completed/Cancelled; `'Accepted'` in `isConfirmedTrip` is a tolerated alias that the BE never sends.
- **The wording lives in one small shared module**, imported by the detail page and the two outside places, so the three cannot drift apart. The detail page's behaviour and text do not change.
- **The question comes after the checks that refuse the save anyway** (already in the plan, 20 stops, not editable), so a traveler is never asked about something that cannot be saved.
- **Quick add asks once.** The saved version is a Draft, and the quick add moves to it, so the next additions to the same plan do not ask again.

## 4. Scope of this PR

1. **Shared copy** (`itineraryAcceptedCopy`): the title, the warning sentence and the after-save sentence.
2. **Detail page tests**: every save path listed in 2.1 shows "Sửa lịch đã chốt?" first on an Active itinerary and sends nothing before confirming (paths without a test today: reorder, add a restaurant, replace a place, remove a place, change a stay, accept a fill suggestion). Expected to pass already; if one fails, that path gets the guard in this PR.
3. **`AddPoiToItinerary`**: confirmation before saving into an Active itinerary; after saving, "Đã thêm địa điểm. Lịch trình đã về bản nháp, hãy mở để chấp nhận lại." and the existing link ("Xem lịch trình đã cập nhật").
4. **`useQuickAddItinerary` + `PoiItineraryBar`**: the same confirmation (the dialog is drawn by the bar, the hook exposes the pending question); after saving the message says the plan is a draft again; the bar's "Xem lịch trình →" is the link.

## 5. Out of scope

- Changing how versions are created or which version the list returns (BE design).
- A list label such as "Cần chấp nhận lại" (needs a BE field; only if the developer asks later).
- Navigation, tickets and group sharing while a plan is a draft.
- QA-06, QA-15, and the other BE items of the report.

## 6. Acceptance criteria

1. In `AddPoiToItinerary` (page and compact) and in the quick add: choosing an Active itinerary and pressing save shows the confirmation; Cancel saves nothing and sends no update request; Confirm saves. A Draft itinerary saves with no question, as today. A plan that already has the place, or already has 20 stops, shows its existing message and asks nothing.
2. After saving into an Active itinerary the message says the plan is a draft again and needs accepting, and the traveler can open it. After saving into a Draft the message is as today.
3. On the detail page of an Active itinerary every save path in 2.1 shows "Sửa lịch đã chốt?" first and sends nothing before the traveler confirms; on a Draft itinerary none asks. The page's text and behaviour are otherwise unchanged.
4. The list, the "Đã chốt" filter, the BE and the detail page's after-save notice are unchanged.
5. New behaviour (items 3 and 4 of section 4) has a test written first and seen failing; the detail page tests are checked by removing the guard for a moment and seeing them fail. `npm run lint`, `npm run typecheck`, `npm run build` pass; the full test run (3 workers, 30 s timeout, with the `npm test` excludes) has no failure that `develop` does not have. Nothing was run on the live site.
