# Bug 03: Demo Caregiver Login Triggers HTTP 400 Error on Firebase Anonymous Auth

> **Important:** Read the `.agents/rules/` folder (`PROJECT_STRUCTURE.md`, `theme.md`, `problem-solving.md`, `code-review.md`) first before making any move.

- **Severity:** Medium
- **Status:** Open
- **Affected Files:**
  - `src/context/AuthContext.tsx` (lines 109–115)
  - `src/services/firebase/authService.ts` (lines 45–53)
  - `firebase/firestore.rules` (lines 22–54)

## Symptom
Clicking **Continue as Demo Caregiver** on `/login` logs a browser console error and failed network request:
- `HTTP 400 https://identitytoolkit.googleapis.com/v1/accounts:signUp?key=...`
- `console.error: Failed to load resource: the server responded with a status of 400 ()`

## Root Cause
`AuthContext.tsx` (`loginDemo`, line 114) calls `signInAnonymouslyWithFirebase()` in the background. Because Anonymous Authentication is not enabled in the configured Firebase project (or fails with HTTP 400), Firebase Identity Toolkit rejects the request with `400`.

Consequences:
1. Every Demo Caregiver sign-in produces a red `400` network/console error.
2. Demo Caregiver remains unauthenticated in Firebase Auth, so Firestore rules requiring `isAuthenticated()` (`elderly`, `public_profiles`, `location_reports` updates) reject/time out and force fallback to local storage / dev API.

## Reproduction
1. Open `/login` with browser DevTools Network/Console open.
2. Click **Continue as Demo Caregiver**.
3. Observe `POST .../accounts:signUp` returning HTTP `400`.

## Proposed Fix
- **Option A (Firebase config):** Enable Anonymous sign-in provider in Firebase Authentication Console if demo mode is intended to sync with Firestore.
- **Option B (Code):** Gate `signInAnonymouslyWithFirebase()` behind an opt-in env flag (e.g. `VITE_ENABLE_DEMO_ANON_AUTH=true`) or avoid calling it automatically in local demo mode so Demo Caregiver runs cleanly without firing failing HTTP 400 requests.

## Verification
- Click **Continue as Demo Caregiver** and verify zero `HTTP 400` network errors or `console.error` entries appear.
