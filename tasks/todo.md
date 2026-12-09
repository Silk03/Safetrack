# Tasks: Hosted Location Tracking Readiness

Source plan: `tasks/plan.md`

---

## Phase 1: Hosting Environment & Cloud Sync Foundation

### Task 1: Verify Firebase & Vercel production configuration
**Description:** Ensure the hosted Vercel app (`https://safe-track-taupe.vercel.app`) is connected to the intended Firebase project with valid environment variables, authorized domains, deployed Firestore rules/indexes, and an explicit configuration guard so missing credentials never fail silently.

**Acceptance criteria:**
- [ ] All `VITE_FIREBASE_*` variables are verified in Vercel (Production & Preview) and match the target Firebase project.
- [ ] `safe-track-taupe.vercel.app` is added to Firebase Console -> Authentication -> Settings -> Authorized domains, and Email/Password auth is enabled.
- [x] `src/services/firebase/firebase.ts` exports an `isFirebaseConfigured()` helper that validates required config keys (`apiKey`, `authDomain`, `projectId`, `appId`) and surfaces a clear configuration error banner if missing.

**Verification:**
- [x] Build succeeds: `npm run build`
- [x] Lint passes: `npm run lint`
- [ ] Manual check: Open `https://safe-track-taupe.vercel.app/login` and verify Firebase Auth sign-in communicates with the target project without `auth/unauthorized-domain` or invalid-api-key errors.

**Dependencies:** None

**Files likely touched:**
- `src/services/firebase/firebase.ts`
- `src/pages/auth/LoginPage.tsx`
- `.env.example`

**Estimated scope:** Small (2-3 files)

---

### Task 2: Harden `vercel.json` headers & gate dev-only `/api/*` polling
**Description:** Add production HTTP security headers (explicitly permitting `geolocation=(self)` for finder GPS capture) to `vercel.json`, disable dev-server `/api/reports` and `/api/qr-status` calls outside `import.meta.env.DEV`, and wire Firestore `onSnapshot` to resolve `onInitialSync`.

**Acceptance criteria:**
- [x] `vercel.json` sets `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, and `Permissions-Policy: geolocation=(self)` while preserving SPA rewrites for `/s/:token`.
- [x] `reportService.ts` and `qrService.ts` skip `/api/reports` and `/api/qr-status` network calls when `!import.meta.env.DEV` (eliminating 1.5s polling spam against Vercel's SPA rewrite).
- [x] `subscribeToLocationReports` calls `onInitialSync?.()` when the Firestore `onSnapshot` initial snapshot or error callback fires.

**Verification:**
- [x] Tests pass: `npm run test:e2e -- tests/location-reports.spec.ts`
- [x] Build succeeds: `npm run build`
- [ ] Manual check: Inspect Network tab on hosted build (`npm run preview` or Vercel) — zero `/api/reports` polling requests; map loading spinner clears after Firestore initial sync.

**Dependencies:** Task 1

**Files likely touched:**
- `vercel.json`
- `src/services/reports/reportService.ts`
- `src/services/qr/qrService.ts`

**Estimated scope:** Small (3 files)

---

## Checkpoint: Cloud Foundation
- [x] `npm run lint` and `npm run build` succeed without errors.
- [ ] Hosted deployment connects cleanly to Firebase with security headers present and no dev-API polling spam.

---

## Phase 2: Security Scoping & Auth/Demo Separation

### Task 3: Enforce `caregiverId` ownership in Firestore rules, indexes, and queries
**Description:** Restrict `/elderly` and `/location_reports` access so an authenticated caregiver can only read, update, or delete records belonging to their own `uid`, add required Firestore composite indexes, and deploy updated rules.

**Acceptance criteria:**
- [x] `PublicElderlyView` / `/public_profiles/{qrToken}` includes non-PII `caregiverId` (or rules validate via `get()` on `/public_profiles/$(qrToken)`) without exposing `privateAddress`, `safetyNotes`, or caregiver credentials.
- [x] `firebase/firestore.rules` enforces `resource.data.caregiverId == request.auth.uid` for read/update/delete on `/elderly` and `/location_reports`, and validates `caregiverId` on `/location_reports` `create`.
- [x] `firebase/firestore.indexes.json` defines composite indexes (`caregiverId ASC, createdAt DESC`) for `elderly` and `location_reports`, and `elderlyService.ts` / `reportService.ts` filter queries by `where('caregiverId', '==', uid)`.

**Verification:**
- [x] Build succeeds: `npm run build`
- [x] Deploy rules & indexes: `firebase deploy --only firestore` (deployed to `safetrack-2e32f`)
- [ ] Manual check: Two separate caregiver accounts on hosted site only see their own registered seniors and location reports.

**Dependencies:** Task 2

**Files likely touched:**
- `firebase/firestore.rules`
- `firebase/firestore.indexes.json`
- `src/types/index.ts`
- `src/services/elderly/elderlyService.ts`
- `src/services/reports/reportService.ts`

**Estimated scope:** Medium (5 files)

---

### Task 4: Separate Production Auth Mode from Local Demo Mode & Restrict Registration
**Description:** Disable public self-registration on `/login`, prevent demo/mock Bulacan seed records in `localStorage` from leaking into real authenticated caregiver sessions, ensure subscriptions react to auth state changes, and clearly label Demo Mode as local-only preview.

**Acceptance criteria:**
- [x] Public self-registration tab/form is removed from `LoginPage.tsx` (sign-in and password reset only, with admin-provisioned access notice).
- [x] When signed into a real Firebase Auth caregiver account, `subscribeToElderlyList` and `subscribeToLocationReports` show only that caregiver's Firestore data (rendering a clean EmptyState when empty rather than merging `MOCK_ELDERLY_PROFILES` or `MOCK_LOCATION_REPORTS`).
- [x] Subscriptions in `DashboardPage`, `ReportsPage`, `ElderlyListPage`, and `QrManagementPage` re-bind cleanly when `user?.uid` changes instead of checking `auth.currentUser` once at mount.
- [x] `LoginPage.tsx` and `ProtectedLayout.tsx` display a clear notice when Demo Mode is active stating that cross-device smartphone QR scans require signing into a caregiver account.

**Verification:**
- [x] Tests pass: `npm run test:e2e -- tests/auth.spec.ts tests/elderly-registry.spec.ts`
- [x] Build succeeds: `npm run build`
- [ ] Manual check: Register a fresh caregiver account on hosted site and verify Dashboard/Reports/Elderly start empty with helpful CTAs and zero mock data.

**Dependencies:** Task 3

**Files likely touched:**
- `src/context/AuthContext.tsx`
- `src/pages/auth/LoginPage.tsx`
- `src/layouts/ProtectedLayout.tsx`
- `src/services/elderly/elderlyService.ts`
- `src/services/reports/reportService.ts`

**Estimated scope:** Medium (5 files)

---

## Checkpoint: Auth & Security
- [ ] Cross-account isolation verified on Firestore.
- [ ] Real caregiver login shows zero mock/local data leakage; Demo mode still passes existing E2E tests locally.

---

## Phase 3: Reliable Cross-Device QR & Location Report Delivery

### Task 5: Fix QR sync errors, deleted-token tombstones, and hosted `/qr` UI
**Description:** Ensure caregiver QR mutations fail loudly when Firestore sync fails, persist a deactivation tombstone when deleting a senior so stale `?d=` QR stickers stay blocked across devices, improve slow-network public profile fetch tolerance, and adapt the `/qr` banner for hosted HTTPS origins.

**Acceptance criteria:**
- [x] `createElderlyProfile`, `updateElderlyProfile`, `updateQrStatusInFirestore`, `replaceQrTokenInFirestore`, and `deleteElderlyProfile` propagate Firestore errors in authenticated mode instead of silently swallowing failures after 2.5s.
- [x] `deleteElderlyProfile` writes `{ qrStatus: 'deactivated', deleted: true }` (removing contact/instruction fields) to `/public_profiles/{qrToken}` instead of deleting the doc, and `resolveEffectivePublicView` returns `null` when `liveDoc?.deleted === true` even if `?d=` is present.
- [x] `FinderLandingPage.tsx` allows up to 6s (or updates reactively on late resolution) for `getPublicElderlyByToken` so slow mobile networks still enforce recent deactivations.
- [x] `QrManagementPage.tsx` hides the LAN IP / `npm run dev:https` editor on hosted HTTPS production and displays the live hosted origin (`window.location.origin`); `getEffectivePublicUrl` uses `VITE_PUBLIC_APP_URL` as non-browser fallback.

**Verification:**
- [x] Tests pass: `npm run test:e2e -- tests/qr-management.spec.ts tests/public-finder.spec.ts`
- [x] Build succeeds: `npm run build`
- [ ] Manual check: Delete or deactivate a senior on PC, then scan the previously printed `?d=` QR URL on an incognito phone — verify it shows `Bracelet Deactivated` or `Invalid or Expired QR Code`.

**Dependencies:** Task 4

**Files likely touched:**
- `src/types/index.ts`
- `src/services/qr/qrService.ts`
- `src/services/elderly/elderlyService.ts`
- `src/pages/public/FinderLandingPage.tsx`
- `src/pages/qr/QrManagementPage.tsx`

**Estimated scope:** Medium (5 files)

---

### Task 6: Make public location submission fail-loudly with validation & retry
**Description:** Remove silent failure masking on finder location submission so mobile finders get honest delivery confirmation, input-length validation matching `firestore.rules`, and a one-tap retry + direct call fallback on network failure.

**Acceptance criteria:**
- [x] `submitFoundLocationReport` uses a mobile-tolerant `8000ms` timeout for Firestore `setDoc` and rejects on failure/timeout in hosted mode instead of catching and returning silently.
- [x] `FinderLandingPage.tsx` `handleSubmitReport` only sets `reportSubmitted = true` after `submitFoundLocationReport` resolves; on error it renders an accessible alert with a **Retry Sending Pin** button and **Call Caregiver Directly** link.
- [x] `finder-message-input` enforces `maxLength={1000}` (matching `firestore.rules` `finderMessage.size() <= 1000`), and `submitFoundLocationReport` attaches `caregiverId` when available from `public_profiles`.

**Verification:**
- [x] Tests pass: `npm run test:e2e -- tests/public-finder.spec.ts`
- [x] Build succeeds: `npm run build`
- [ ] Manual check: Simulate offline/blocked Firestore request on `/s/:token` and confirm error + retry UI appears instead of `"Location Shared with Caregiver!"`.

**Dependencies:** Task 5

**Files likely touched:**
- `src/services/reports/reportService.ts`
- `src/pages/public/FinderLandingPage.tsx`
- `src/services/qr/qrService.ts`

**Estimated scope:** Small (3 files)

---

## Checkpoint: Cross-Device Tracking End-to-End
- [ ] Real smartphone scan on cellular network submits a GPS pin that appears on the hosted caregiver `/dashboard` and `/reports` within ~2 seconds.
- [ ] Failed/offline submissions never show false confirmation and support instant retry.

---

## Phase 4: Hosted Geolocation, Alerting & Verification

### Task 7: Add Vercel `/api/geo-region` fallback & harden Nominatim search
**Description:** Replace rate-limited third-party IP lookup (`ipwho.is`) in hosted production with a zero-key Vercel serverless function reading `x-vercel-ip-*` headers, and harden `PinPickerMap` place search against Nominatim rate limits/blocking.

**Acceptance criteria:**
- [x] Add `api/geo-region.ts` (Vercel Serverless Function) returning `{ success, latitude, longitude, city }` from `x-vercel-ip-latitude`, `x-vercel-ip-longitude`, `x-vercel-ip-city` headers, and update `useGeolocation.ts` to try `/api/geo-region` first before `ipwho.is`.
- [x] `PinPickerMap.tsx` throttles/debounces Nominatim requests (or routes through a lightweight `/api/geocode` proxy with a compliant `User-Agent`) and displays clear fallback guidance when rate-limited or offline.

**Verification:**
- [x] Build succeeds: `npm run build`
- [x] Tests pass: `npm run test:e2e -- tests/public-finder.spec.ts`
- [ ] Manual check: Deny GPS on hosted `/s/:token`, tap "Pin Location Manually on Map", confirm map centers near user's city without 429 errors, and place search works cleanly.

**Dependencies:** Task 6

**Files likely touched:**
- `api/geo-region.ts`
- `src/hooks/useGeolocation.ts`
- `src/components/map/PinPickerMap.tsx`

**Estimated scope:** Small (3 files)

---

### Task 8: Polish hosted caregiver alerts, E2E coverage & live verification
**Description:** Surface real-time sync errors and browser notifications for urgent incoming reports on the caregiver portal, add E2E tests for hosted failure/tombstone behavior, and execute live production verification on `https://safe-track-taupe.vercel.app`.

**Acceptance criteria:**
- [x] `DashboardPage.tsx` and `ReportsPage.tsx` display non-intrusive sync error banners if Firestore `onSnapshot` errors (e.g., `permission-denied`) and optionally trigger Web Notification API alerts for new `pending` reports when permitted.
- [ ] `tests/public-finder.spec.ts` and `tests/location-reports.spec.ts` include coverage for failed submission retry state, `1000`-char message limit, and deleted-token tombstone handling.
- [ ] All checks (`npm run lint`, `npm run build`, `npm run test:e2e`) pass, and end-to-end live verification on `https://safe-track-taupe.vercel.app` is recorded.

**Verification:**
- [x] Lint passes: `npm run lint`
- [x] Build succeeds: `npm run build`
- [x] Full E2E suite passes: `npm run test:e2e`
- [ ] Live smoke test on `https://safe-track-taupe.vercel.app`: Caregiver login -> Register senior -> Scan QR on phone -> Submit GPS pin -> Verify live map pin & alert -> Mark Contacted -> Resolve -> Archive/Delete QR check.

**Dependencies:** Task 7

**Files likely touched:**
- `src/pages/dashboard/DashboardPage.tsx`
- `src/pages/reports/ReportsPage.tsx`
- `tests/public-finder.spec.ts`
- `tests/location-reports.spec.ts`

**Estimated scope:** Medium (4 files)

---

## Checkpoint: Hosted Production Ready
- [ ] All tasks and acceptance criteria checked off.
- [ ] Code review completed against `.agents/rules/code-review.md` and `.agents/rules/theme.md`.
- [ ] Hosted location tracking verified end-to-end across separate physical devices.
