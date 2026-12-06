# Bug 02: Deactivated or Revoked Bracelet Still Shows Active When Scanning `?d=` QR URLs

> **Important:** Read the `.agents/rules/` folder (`PROJECT_STRUCTURE.md`, `theme.md`, `problem-solving.md`, `code-review.md`) first before making any move.

- **Severity:** High
- **Status:** Open
- **Affected Files:**
  - `src/pages/public/FinderLandingPage.tsx` (lines 67–126)
  - `src/services/elderly/elderlyService.ts` (lines 282–380)
  - `vite.config.ts` (dev sync API)

## Symptom
When a caregiver generates/prints a QR code (whose URL embeds `?d=...` with `s: "active"`), and later **deactivates** the patient/bracelet or **revokes & replaces** the token in Demo Mode (or when Firestore writes are unauthenticated), scanning or opening the old `?d=` URL still displays the senior as **active** instead of **Bracelet Deactivated**.

## Root Cause
1. In `FinderLandingPage.tsx` (lines 97–102):
   - After `getPublicElderlyByToken(token)` returns `null` (or times out), `FinderLandingPage` immediately runs `setPublicData(initialDecoded)` and `return`s **before** checking `getLocalElderlyRecords()` on lines 105–118.
   - As a result, even on the same browser/device, the stale `?d=` payload (`qrStatus: 'active'`) overrides the updated local status (`qrStatus: 'deactivated'`).
2. For cross-device LAN scans in dev/demo mode (without authenticated Firestore writes), there is no dev API endpoint syncing bracelet `qrStatus` / revoked tokens between the caregiver's browser and a scanning phone.

## Reproduction
1. Log in as Demo Caregiver and register a senior (or view an existing active senior's QR link containing `?d=...`).
2. Copy the QR link (`/s/:token?d=...`).
3. Deactivate the bracelet on `/qr` or Archive the senior on `/elderly`.
4. Open the copied `?d=` URL: the active profile page still loads instead of the **Bracelet Deactivated** screen.

## Proposed Fix
1. In `FinderLandingPage.tsx`, check `getLocalElderlyRecords()` (and any live/dev status source) **before** falling back to `initialDecoded`, or merge `qrStatus` from the latest known profile record so deactivation/revocation always overrides the static `?d=` snapshot.
2. Optionally add a lightweight dev API endpoint in `vite.config.ts` (e.g., `/api/qr-status`) alongside `/api/reports` so cross-device LAN scans also reflect deactivation/revocation when Firestore auth is unavailable.

## Verification
- Deactivate a bracelet on `/qr` (or Archive on `/elderly`), then open both `/s/:token` and `/s/:token?d=...` (including from an unauthenticated context) and verify **Bracelet Deactivated** is rendered.
