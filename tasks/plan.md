# Implementation Plan: Hosted Location Tracking Readiness (Vercel + Firebase)

**Target Deployment:** `https://safe-track-taupe.vercel.app`  
**Rules Reviewed:** `.agents/rules/PROJECT_STRUCTURE.md`, `.agents/rules/code-review.md`, `.agents/rules/problem-solving.md`, `.agents/rules/theme.md`

---

## Overview

SafeTrack currently runs smoothly in local LAN development because `vite.config.ts` mounts custom Vite middleware (`/api/reports` and `/api/qr-status`) backed by local JSON files (`.safetrack-reports.json`, `.safetrack-qr-status.json`), and `reportService.ts` / `elderlyService.ts` fall back to `localStorage` and static `MOCK_*` data whenever Firestore fails or runs unauthenticated.

On Vercel (`https://safe-track-taupe.vercel.app`), `vercel.json` rewrites all routes to `/index.html`, so `/api/reports` and `/api/qr-status` do not exist. Cross-device location tracking from a finder's smartphone to a caregiver's dashboard depends **100% on Firebase Auth and Cloud Firestore**. Right now, several gaps block reliable, secure hosted operation:

1. **Silent Cloud Write Failures:** `submitFoundLocationReport` (`src/services/reports/reportService.ts`) uses a 2.5s timeout and catches errors without throwing, and `FinderLandingPage.tsx` sets `reportSubmitted = true` even inside `catch`—falsely telling a finder their pin was sent if Firestore is unconfigured, slow on mobile data, or rejected by security rules.
2. **Dev-Only API Polling in Production:** `subscribeToLocationReports` polls `GET /api/reports` every 1.5s even on Vercel (hitting the SPA rewrite every 1.5s), while `onSnapshot` never triggers `onInitialSync`.
3. **Demo Mode vs. Hosted Auth Confusion:** `AuthContext.tsx` Demo mode leaves `auth.currentUser === null` (unless anonymous auth is configured), so hosted caregivers using Demo mode never receive live Firestore reports or publish `/public_profiles/{qrToken}`. Conversely, authenticated caregivers still get `MOCK_ELDERLY_PROFILES` and `MOCK_LOCATION_REPORTS` merged into their dashboard.
4. **Overly Permissive Firestore Rules:** `firebase/firestore.rules` allows any `request.auth != null` user (including any newly registered user on `/login`) to read/write/delete **all** `/elderly` records and `/location_reports`.
5. **Deleted QR Resurrection via `?d=`:** `deleteElderlyProfile` deletes `/public_profiles/{qrToken}`. When a phone scans a printed QR with `?d=...`, `resolveEffectivePublicView` falls back to `initialDecoded` (`?d=`) and shows the deleted senior as active.
6. **Misleading LAN UI & Unproxied Third-Party Lookups:** `QrManagementPage.tsx` always displays a local Wi-Fi IP (`192.168.1.12:5173`) banner even on HTTPS production; `useGeolocation.ts` relies on rate-limited `ipwho.is`, and `PinPickerMap.tsx` calls OpenStreetMap Nominatim directly from the browser.

---

## Architecture Decisions

1. **Firebase Firestore as the Single Cross-Device Source of Truth in Production**
   - Dev-only `/api/reports` and `/api/qr-status` remain gated to `import.meta.env.DEV` so local Playwright tests and LAN testing keep working without hitting Vercel's SPA rewrite in production.
2. **Per-Caregiver Data Ownership (`caregiverId == request.auth.uid`)**
   - `ElderlyProfile` already defines `caregiverId?: string` (`src/types/index.ts`). Enforcing `caregiverId` in `firestore.rules` and Firestore queries prevents cross-account PII leaks while keeping public QR reads (`/public_profiles/{qrToken}` `get: true`) limited strictly to non-sensitive assistance fields (`PublicElderlyView` + internal `caregiverId` or rule lookup).
3. **Fail-Loudly Public Submission with Retry & Call Fallback**
   - A finder's phone must never display `"Location Shared with Caregiver!"` unless the Firestore write actually succeeds. On failure/timeout, keep the form interactive with a clear non-blaming error, a one-tap **Retry** button, and the prominent **Call Caregiver** action (`theme.md`).
4. **Tombstone Document on QR Deletion/Revocation**
   - Replacing or deleting a senior updates `/public_profiles/{qrToken}` with `{ qrStatus: 'deactivated', deleted: true }` (scrubbing contact/instruction fields on delete) rather than deleting the document, so stale `?d=` QR stickers are always blocked cross-device.
5. **Vercel-Native IP Region Hint + Compliant Place Search**
   - Use Vercel's built-in geo headers (`x-vercel-ip-latitude`, `x-vercel-ip-longitude`, `x-vercel-ip-city`) via a tiny serverless endpoint (`/api/geo-region`) when hosted on Vercel, avoiding `ipwho.is` 429 rate limits.

---

## Task List

### Phase 1: Hosting Environment & Cloud Sync Foundation
- [ ] **Task 1: Verify Firebase & Vercel production configuration** — Validate `VITE_FIREBASE_*` env vars in Vercel, add `safe-track-taupe.vercel.app` to Firebase Authorized Domains, deploy initial `firestore.rules` & `firestore.indexes.json`, and add a runtime `isFirebaseConfigured()` diagnostic check in `src/services/firebase/firebase.ts`.
- [ ] **Task 2: Harden `vercel.json` headers & gate dev-only `/api/*` polling** — Add security headers (`Permissions-Policy: geolocation=(self)`, `X-Frame-Options`, `X-Content-Type-Options`, `Referrer-Policy`) to `vercel.json`; gate `/api/reports` and `/api/qr-status` calls in `reportService.ts` and `qrService.ts` behind `import.meta.env.DEV`; trigger `onInitialSync` from Firestore `onSnapshot`.

### Checkpoint: Cloud Foundation
- [ ] `npm run build` and `npm run lint` pass cleanly.
- [ ] Hosted site at `https://safe-track-taupe.vercel.app` connects to Firebase without console config errors or 1.5s `/api/reports` polling spam.

### Phase 2: Security Scoping & Auth/Demo Separation
- [ ] **Task 3: Enforce `caregiverId` ownership in Firestore rules, indexes, and queries** — Update `firebase/firestore.rules`, `firebase/firestore.indexes.json`, `elderlyService.ts`, and `reportService.ts` so authenticated caregivers can only read/write/delete their own `/elderly` and `/location_reports` documents.
- [ ] **Task 4: Separate Production Auth Mode from Local Demo Mode** — Stop merging `MOCK_*` / `localStorage` records into authenticated Firebase caregiver sessions; reactively tie subscriptions in `elderlyService.ts` and `reportService.ts` to `auth.currentUser` changes; clearly badge Demo Mode as "Local Preview (no cross-device sync)" in `LoginPage.tsx` and `ProtectedLayout.tsx`.

### Checkpoint: Auth & Security
- [ ] Two separate Firebase caregiver accounts cannot see each other's seniors or location reports.
- [ ] Newly registered hosted caregiver sees a clean empty state (no fake Bulacan mock data).
- [ ] Public `/s/:token` still exposes zero private PII (`privateAddress`, `safetyNotes`, caregiver credentials).

### Phase 3: Reliable Cross-Device QR & Location Report Delivery
- [ ] **Task 5: Fix QR sync errors, deleted-token tombstones, and hosted `/qr` UI** — Surface Firestore write errors in `elderlyService.ts`; write `{ qrStatus: 'deactivated', deleted: true }` tombstones on deletion so stale `?d=` QR stickers stay blocked; extend slow-network `getPublicElderlyByToken` timeout in `FinderLandingPage.tsx`; replace the dev LAN IP banner on `QrManagementPage.tsx` with the live hosted origin when on HTTPS production.
- [ ] **Task 6: Make public location submission fail-loudly with validation & retry** — Increase Firestore write timeout in `submitFoundLocationReport` to mobile-safe `8000ms` and propagate errors instead of swallowing them; remove the optimistic `catch -> setReportSubmitted(true)` in `FinderLandingPage.tsx`; enforce `maxLength={1000}` on `finder-message-input` to match `firestore.rules`; show retry + direct call fallback on error.

### Checkpoint: Cross-Device Tracking End-to-End
- [ ] Smartphone on cellular data scanning a hosted QR submits a GPS pin that appears in real time (< 2s) on the caregiver's hosted `/dashboard` and `/reports`.
- [ ] Simulated offline/rule-denied submission shows an error + retry button instead of falsely confirming delivery.
- [ ] Deactivated or deleted QR tokens show the deactivated/invalid screen even when scanned with stale `?d=`.

### Phase 4: Hosted Geolocation, Alerting & Verification
- [ ] **Task 7: Add Vercel `/api/geo-region` fallback & harden Nominatim search** — Add lightweight Vercel serverless endpoint reading `x-vercel-ip-*` headers for `seedManualPinFromRegion` in `useGeolocation.ts` (falling back to `ipwho.is` locally); debounce/rate-limit and handle errors cleanly for Nominatim place search in `PinPickerMap.tsx`.
- [ ] **Task 8: Polish hosted caregiver alerts, tests, and live launch verification** — Surface Firestore listener errors in `DashboardPage.tsx` / `ReportsPage.tsx`, add optional Browser Notification API alert for urgent incoming reports, update Playwright E2E specs for new error/tombstone/auth separation behavior, and execute live hosted verification on `https://safe-track-taupe.vercel.app`.

### Checkpoint: Hosted Production Ready
- [ ] `npm run lint`, `npm run build`, and `npm run test:e2e` all pass after final edits.
- [ ] Live end-to-end smartphone-to-caregiver verification completed on `https://safe-track-taupe.vercel.app`.

---

## Risks and Mitigations

| Risk | Impact | Mitigation |
|---|---|---|
| Vercel env vars missing or pointing to wrong Firebase project | High (auth & Firestore fail silently or hit wrong DB) | Add `isFirebaseConfigured()` startup check + verify Production & Preview env vars in Vercel Dashboard |
| `firestore.rules` or `firestore.indexes.json` not deployed after update | High (`permission-denied` or `failed-precondition` missing index errors on queries) | Deploy rules + indexes via `firebase deploy --only firestore` before testing hosted app |
| Breaking local Playwright E2E suite that relies on Demo mode + `/api/reports` | Med (CI/local tests fail) | Gate `/api/*` sync on `import.meta.env.DEV` and preserve Demo mode localStorage flow behind explicit `DEMO_SESSION_KEY` |
| `caregiverId` on `public_profiles` could leak internal UID if abused | Low (UID is opaque, not PII/email/phone, and token is 128-bit UUID) | Alternative: use a Firebase Cloud Function (`submitReport`) to look up `caregiverId` server-side; document choice in Task 3 |
| OpenStreetMap Nominatim rate-limiting or blocking browser User-Agent | Med (manual place search fails in production) | Proxy via Vercel serverless `/api/geocode` with `User-Agent: SafeTrack/1.0` + 1s throttle, or gracefully guide manual map tap |
| Mobile 3G/4G cold-start latency causes premature Firestore timeouts | High (finder sees false failure or stale `?d=` status) | Use 6–8s timeouts, allow late `getPublicElderlyByToken` resolution to update view, and provide one-tap Retry |

---

## Open Questions (Resolved)

1. **Multi-caregiver vs. Single-organization model:** Strict `caregiverId == auth.uid` isolation confirmed — each caregiver account sees only the seniors and location reports belonging to their own account.
2. **Public Registration on `/login`:** Restricted — public self-registration is disabled on `/login` (accounts are provisioned by an administrator in Firebase Console).
3. **Caregiver Background Notifications:** Real-time in-app dashboard + optional browser `Notification` API is sufficient for now.
