# Web: POI Explore "Dành cho bạn" gaps

Status: draft for approval, 2026-12-21.
Base: `origin/develop` at `823e9868`. Branch: `feat/poi-explore-recommendations`.
Backend counterpart: `Capstone_BE/specs/poi-explore-personalization-gaps-spec.md` (context, data check, ranking
rules). Owner decision (2026-12-21): supplementary feature, Report 3 not changed.

## 1. What already exists on `develop`

`/pois` (`ExplorePoisPage`) has the "Dành cho bạn" tab for Travelers (`PoiDiscoveryBar`), the city picker when
GPS is not available, the "Cập nhật sở thích" hint when the profile has no interests (`noProfile`), a fallback to
"Nổi bật" when the personalized request fails, and the reason on each promoted `PoiCard`.

## 2. Scope

### W1. Guests see the tab and are invited to sign in

- When nobody is signed in (`sessionStatus === 'unauthenticated'`), `PoiDiscoveryBar` shows "Dành cho bạn".
- Selecting it goes to sign-in with a return URL to `/pois?feed=personalized` plus the current city if any.
  It does not call the API.
- Signed-in users whose role is not Traveler still do not see the tab (the endpoint is Traveler only).
- While the session is restoring, the tab is not shown, to avoid a flash.

### W2. "Không quan tâm" on promoted cards

- Shown only when all are true: Traveler, current feed is "Dành cho bạn", the card has a `recommendationReason`,
  and the place is not in the traveler's favorites.
- Selecting it:
  1. hides the card at once and keeps its id in a page-level "dismissed" set for the rest of the visit; later
     pages and reloads of the list filter it out on the client;
  2. shows a status message "Đã ẩn «Tên» khỏi gợi ý." with a "Hoàn tác" button for 5 seconds;
  3. if "Hoàn tác" is selected in time, the card comes back and nothing is sent;
  4. otherwise sends `POST {apiBase}/recommendation-feedback` with
     `{ clientEventId: crypto.randomUUID(), eventType: 'Dislike', poiId, itineraryId: null, source: 'Explore' }`.
     A pending dismissal is also sent when the page unmounts.
- If the request fails, the card stays hidden for this visit and no error is shown: the signal is optional and
  the traveler's action already took effect on screen.
- The button has an accessible name including the place name and a 44 px touch target.

## 3. Files (expected)

- `src/features/public/pois/components/PoiDiscoveryBar.tsx` (W1)
- `src/features/public/pois/components/ExplorePoisPage.tsx` (W1 navigation, W2 state and message)
- `src/features/public/pois/components/PoiCard.tsx` (W2 button via an optional `onNotInterested` prop)
- `src/features/public/pois/services/poiApi.ts` (W2 `sendPoiNotInterested`)
- Tests next to each file.

## 4. Acceptance criteria

1. Guest: tab visible; selecting it navigates to sign-in with the return URL; no request to `/pois/discover`.
2. Tour Operator session: tab not visible.
3. Traveler, personalized feed: the button is shown on a card with a reason and not on a card without one or on
   a favorite.
4. Selecting the button hides the card and shows the message; after 5 s exactly one feedback request is sent
   with the body above.
5. "Hoàn tác" within 5 s restores the card and sends nothing.
6. A failed feedback request leaves the card hidden and shows no error.
7. `npm test`, `npm run lint`, `npm run typecheck`, `npm run build` pass.

## 5. Out of scope

A "like" button, the unused `fetchPoiRecommendations`, a separate recommendation carousel (the existing tab
already fills that role), Report 3 changes.
