# TripMate Frontend

## payOS operator channel setup (branch slice)

- TO: `/partner/payment-settings`, accessible after operator approval/contract onboarding. Save credentials/beneficiary details, then trigger verification; server `allowedActions` controls write buttons. Credentials are write-only and submitted through same-origin server routes, never public environment variables or local storage.
- Administrator: `/admin/operator-payment-channels` to filter/paginate channels, approve or disable with reason and expected version. Staff cannot administer channels.
- Tour readiness links to setup when BE reports `payment_channel_not_ready`; draft editing remains available. Existing Traveler payOS checkout uses its existing server payment endpoints and explains `payment.channel_not_ready` without a platform-account fallback.
- **BE prerequisite:** current source `PayOsChannelVerifier` is a stub and pending approval does not persist a webhook URL; fresh-channel approval therefore needs a BE fix before real onboarding/payment E2E can pass. FE tests use mocked transport and do not prove live payOS verification. Current payment DTO also omits beneficiary metadata, so FE does not invent recipient details.
- Scope and validation plan: [screen spec](specs/payos-onboarding-web-screen-spec.md), [implementation plan](plans/payos-onboarding-web-plan.md). No new environment variable is required by this FE slice.

TripMate is a smart travel planning and travel services platform. This repository contains its responsive Next.js Web application.

## Android app download

The landing page links to the demo APK from `TRIPMATE_ANDROID_APK_URL` when configured. Use a direct public HTTPS download, such as an APK asset on a public GitHub Release. For a local demo, download the Android build from the mobile repository's CD workflow, extract its APK and place it at `public/downloads/tripmate-demo.apk` before starting or building the web app. When neither source is available, the page shows the Android release status and keeps the web links available.

## Engineering Documentation

The canonical team guideline is [Frontend Engineering Convention](docs/FRONTEND_ENGINEERING_CONVENTION.md). It defines architecture, routing, UI, state/API boundaries, security, testing, review, and incremental migration. Its dated audit distinguishes existing implementation from proposed standards and branch-specific work; older implementation inventories below may lag source changes. Product scope remains governed by the approved SRS and [Web scope matrix](docs/WEB_SCOPE_MATRIX.md).

Current migration evidence, verification limits and unresolved requirements are recorded in the [migration final report](docs/FRONTEND_MIGRATION_FINAL_REPORT.md). Older inventories below are historical implementation snapshots; consult the report and current source before treating them as current integration status.

## Project Scope

The approved Web product model contains four areas:

- **Public Web:** the landing page and supported Guest discovery and account flows.
- **Traveler Web:** Traveler functions classified as shared Web/Mobile by the approved SRS.
- **Tour Operator Web:** Tour Operator functions classified as shared Web/Mobile by the approved SRS.
- **Administrator Web:** the Web-only administration workspace.

Some active-trip and device-dependent functions remain Mobile-only in the separate Flutter application. The canonical use-case boundary is documented in [`docs/WEB_SCOPE_MATRIX.md`](docs/WEB_SCOPE_MATRIX.md). `src/legacy/mobile` contains historical visual references only; its files are not production Web routes and do not determine platform ownership.

## Technology Stack

- Next.js 16 with the App Router
- React 19
- TypeScript 5
- Tailwind CSS 4
- ESLint 9 with the Next.js configuration
- npm

## Project Structure

```text
app/                         Next.js routes, layouts, metadata, and global styles
  admin/
    login/                   Administrator login placeholder
    (console)/               Administrator dashboard and tour-review routes
src/
  components/                Shared brand, navigation, and UI components
  data/                      Current mock and prototype data
  features/
    public/                  Current Public Landing Page feature
    admin/                   Current Administrator dashboard and tour-review features
  legacy/mobile/             Historical, non-routed visual references
  lib/                       Shared route definitions
  types/                     Shared TypeScript types
```

## Getting Started

### Prerequisites

- Node.js 20.9 or later
- npm

### Installation

```bash
git clone https://github.com/FPTUCapstone/Capstone_FE.git
cd Capstone_FE
npm install
npm run dev
```

Open [http://localhost:3001](http://localhost:3001) in a browser.

## Available Scripts

| Command | Purpose |
| --- | --- |
| `npm run dev` | Start the development server on port 3001. |
| `npm run build` | Create an optimized production build. |
| `npm run start` | Serve the production build on port 3001. |
| `npm test` | Run the POI Node tests and the Vitest suite once. |
| `npm run lint` | Run ESLint across the repository. |
| `npm run typecheck` | Run TypeScript checks without emitting files. |

## Environment Variables

Admin sign-in, UC-52 Create POI, and the UC-12 public POI proxy require the server-only `TRIPMATE_API_BASE_URL` backend origin (for example, `http://localhost:5021` for a local backend). Production requires HTTPS and the variable must be set in the Vercel server environment for every deployed target; `NEXT_PUBLIC_API_URL` cannot configure the server proxy. Use the backend build containing both Create POI and `GET /api/v1/admin/pois/catalogue`. No tokens or server secrets use a `NEXT_PUBLIC_` variable. Behind a reverse proxy, `TRIPMATE_WEB_ORIGIN` may specify the canonical Web origin for mutation origin checks. See [UC-52 integration and verification](docs/UC52-API-INTEGRATION.md).

`next.config.ts` also proxies any `/api/v1/*` request that no Route Handler in `app/api/v1` handles to `TRIPMATE_API_BASE_URL` (a `fallback` rewrite, so existing handlers keep priority). On deployed hosts set `NEXT_PUBLIC_API_URL=/api/v1` so browser auth calls go to the Web origin: the backend's `SameSite=Lax` refresh cookie is not sent on cross-site `fetch` calls, which otherwise loses the session on reload. The rewrite is read at build time, so changing `TRIPMATE_API_BASE_URL` requires a redeploy.

The public account flows also read Firebase Web config and an API base URL from `NEXT_PUBLIC_*` variables. Create a local Next.js environment file from the template:

```bash
cp .env.example .env.local
```

The public POI category chips are deliberately disabled in production until Backend provides an approved public category catalogue. `NEXT_PUBLIC_POI_CATEGORY_PREVIEW=true` is a development-only visual preview and must not be used to claim production category filtering.

UC-11 itinerary demo fixtures are disabled by default. They require the exact public opt-in `NEXT_PUBLIC_ENABLE_DEMO_FIXTURES=true` in a non-production environment plus an explicit demo request; production always rejects fixtures regardless of the flag.

### TM-70 local Search V2 functional smoke

The existing `/tours` search and `/api/tours` legacy contract remain the default. The approved development Search V2 UI is opt-in through the server-only variables `TM70_SEARCH_DEV_ENABLED=true`, `TM70_SEARCH_DEV_ORIGIN`, `TM70_SEARCH_DEV_BACKEND_ORIGIN`, and an ephemeral `TM70_SEARCH_DEV_KEY` (at least 32 characters, matching Backend). Never prefix the key with `NEXT_PUBLIC_`, commit it, or put it in a browser request. `/api/dev/tours/search` and `/api/dev/tours/categories` attach it only from the Next server to the configured numeric loopback Backend origin. Production builds and runtimes always disable this feature.

Run only with a loopback listener: `npm run dev -- --hostname 127.0.0.1 -p 3017`, then open the exact configured origin `http://127.0.0.1:3017/tours`. Verify the listener is bound to `127.0.0.1` before testing. Do not expose it through `0.0.0.0`, a proxy, a tunnel, or public staging. Request URL/Host/Origin and the pinned Next-generated forwarding metadata are validated, but HTTP headers do not prove the peer address. The loopback listener is a required security boundary; public staging requires a separately approved authenticated access path.

Development mode supports `lexical`, `semantic`, and `hybrid` with the canonical V2 filters. Categories come from the active Backend catalogue; category codes are sent unchanged. SQL remains authoritative for business filters. Semantic smoke has no relevance threshold and hybrid uses Backend's experimental RRF setting; neither is a production relevance decision. Exceeding 256 semantic corpus tours, missing/stale/incompatible vectors, invalid candidates, or unavailable SQL/vector/embedding dependencies produce explicit errors instead of fabricated empty or partial results. Clearing the flag/key and restarting Next restores the legacy UI; no SQL cleanup or production activation is involved. SEM-D1–D5 remain open.

### Firebase Web configuration

The Firebase client (`src/lib/firebase.ts`) requires these variables to be set. They are the public Firebase **Web App** config that ships in the browser bundle — they are **not** secrets, and you must **never** put Firebase Admin / service-account credentials in the frontend.

1. Open the Firebase Console → **Project settings** → **General** → **Your apps** → **SDK setup and configuration** and copy the web app config.
2. Fill the corresponding `NEXT_PUBLIC_FIREBASE_*` values in `.env.local`:

   ```dotenv
   NEXT_PUBLIC_FIREBASE_API_KEY=...
   NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN=...
   NEXT_PUBLIC_FIREBASE_PROJECT_ID=...
   NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET=...
   NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID=...
   NEXT_PUBLIC_FIREBASE_APP_ID=...
   NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID=...   # optional (Analytics)
   ```

3. **Restart the Next.js dev server** after changing any `NEXT_PUBLIC_*` value — these are inlined at build/dev-server start, so edits do not hot-reload.

If a required variable is missing, the app fails fast at startup with a clear message listing the missing key(s) (see `src/lib/firebaseConfig.ts`) instead of an opaque `initializeApp()` runtime error.

Do not commit `.env.local` or any secret values.

## Application Architecture

The SRS permits future approved feature modules under `src/features/public`, `src/features/traveler`, `src/features/operator`, and `src/features/admin`. Directories and routes are created only when an approved feature is implemented; this repository currently implements only the routes listed below.

### Public Web

- `/` — Public Landing Page
- `/sign-in` — Public Traveler and Tour Operator sign-in prototype
- `/register` — Traveler registration prototype
- `/verify-account` — Traveler account verification prototype
- `/forgot-password` — Progressive public password-recovery prototype

### Tour Operator Web

- `/partner/register` — Tour Operator registration and Application Submitted state
- `/partner/application` — Pending Review, Rejected, and Approved application-status variants
- `/partner/application/resubmit` — Rejected-application correction and resubmission prototype

### Admin Web

- `/admin/login` — Real Administrator sign-in through the backend; access token is held in an HttpOnly cookie
- `/admin/catalogue/points-of-interest/new` — UC-52 Create POI with live catalogue IDs, API validation and duplicate confirmation
- `/admin/forgot-password` — Progressive Administrator password-recovery prototype
- `/admin` — Administrator dashboard
- `/admin/tours/reviews` — Mock tour-review queue
- `/admin/tours/reviews/[id]` — Mock tour-review detail and decision UI

Admin sign-in and UC-52 now use backend authentication and authorization. Other Admin pages and password recovery remain prototypes; this change does not integrate those flows. A backend Active Administrator and existing category records are required. Session expiry requires sign-in again; no refresh endpoint is available yet.

### Wider TripMate architecture context

- **Backend:** The separate ASP.NET Core Web API supplies Admin sign-in, POI catalogue references and POI creation. Other prototype features are not yet connected.
- **Mobile:** A separate Flutter application serves supported Guest, Traveler, and Tour Operator functions, including Mobile-only navigation, offline, travel-group, commercial-service, and QR-scanning experiences.

## Current Development Status

### Implemented

- Next.js App Router project structure
- Public Landing Page
- Public and Administrator authentication and password-recovery flows
- Traveler registration and account verification
- Tour Operator registration, submission, application status, and resubmission flows
- Administrator layout, dashboard, tour-review queue, and review detail routes
- Responsive styling and shared Web components

### Prototype / mock

- Batch 1 account forms, status variants, validation, loading, error, and success behavior
- Tour-review data and moderation interactions
- Content used by the current public, partner, and admin screens

### Planned / not yet integrated

- Remaining approved Traveler, Tour Operator, Public, and Administrator Web screens identified by the Web scope matrix
- Authentication and route protection outside Admin sign-in/UC-52
- Backend API integration and persistent data for the remaining prototype features
- Production environment configuration
- Live platform services such as maps and payments

## Contract onboarding deployment gate

Contract template administration and `/partner/contract` require the matching Backend
migrations, private artifact storage, isolated renderer and configured SMTP/Gmail
sender. Keep Backend contract signing disabled until those dependencies and hosting
limits have been verified.

The private BFF buffers PDF downloads and uses base64 JSON for the signing preview.
This is verified locally, not as a large-file Vercel integration. Vercel's 4.5 MB
response limit means previews over approximately 3.3 MB and binary downloads over
4.5 MB need a different private delivery strategy. The 10 MB DOCX upload limit also
exceeds the default Vercel request limit. Production enablement requires compatible
private delivery/upload or a host supporting the specified sizes. Increasing a
request limit does not remove the response limit. See
[Vercel response limits](https://vercel.com/docs/errors/function_response_payload_too_large).

## Git Repository

Official repository: [https://github.com/FPTUCapstone/Capstone_FE](https://github.com/FPTUCapstone/Capstone_FE)

## Contribution Workflow

1. Pull the latest changes from the official repository.
2. Create or use the branch assigned to the task.
3. Implement the scoped change.
4. Run `npm test`, `npm run lint`, `npm run typecheck`, and `npm run build`.
5. Commit with a meaningful message.
6. Push the branch (coding agents require explicit developer direction).
7. Open a Pull Request for review (coding agents require explicit developer direction).
