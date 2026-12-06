# Bug 01: Public Finder Auto-GPS Gets Stuck Disabled on `?d=` QR Links

> **Important:** Read the `.agents/rules/` folder (`PROJECT_STRUCTURE.md`, `theme.md`, `problem-solving.md`, `code-review.md`) first before making any move.

- **Severity:** High
- **Status:** Open
- **Affected Files:**
  - `src/pages/public/FinderLandingPage.tsx` (lines 128–134)
  - `src/hooks/useGeolocation.ts` (lines 62–67, 113–123)
  - `src/components/ui/Button.tsx` (line 32)
  - `src/main.tsx` (line 7)

## Symptom
When opening a generated QR URL that includes the encoded `?d=` payload (such as the URL printed on QR cards/bracelets), the **Capture My Current GPS Location** button can get stuck in a permanent loading/disabled state in development mode (`npm run dev`), never acquiring GPS coordinates automatically.

## Root Cause
1. When `?d=` is present, `initialDecoded` populates `publicData` on the very first render.
2. In `FinderLandingPage.tsx` (lines 128–134), the auto-GPS `useEffect` sets `hasAutoRequestedLocation.current = true` and calls `handleGetLocation()`, which sets `isLocating = true` and starts `navigator.geolocation.watchPosition`.
3. Under React `<StrictMode>` (`src/main.tsx` line 7), React runs an immediate mount → unmount → remount cycle:
   - Unmount runs `useGeolocation`'s cleanup (`sessionIdRef.current += 1; clearActiveWatch()`), which cancels the active `watchPosition` **without resetting `isLocating` to `false`**.
   - Remount skips `handleGetLocation()` because `hasAutoRequestedLocation.current` is already `true`.
4. `Button.tsx` (line 32) applies `disabled={disabled || isLoading}`, leaving **Capture My Current GPS Location** disabled with a spinning indicator.

## Reproduction
1. Open a generated QR URL with `?d=...` under `npm run dev` (with geolocation permission granted).
2. Observe the **Location Access Requested** banner / **Capture My Current GPS Location** button stays spinning and never populates GPS coordinates unless **Or Pin Your Exact Spot Manually on Map** is clicked.

## Proposed Fix
- In `useGeolocation.ts`, reset `setIsLocating(false)` and `setIsRefining(false)` in the unmount cleanup (`useEffect` lines 62–67) or manage auto-start safely across StrictMode remounts.
- In `FinderLandingPage.tsx`, reset `hasAutoRequestedLocation.current = false` in the auto-request effect's cleanup if coordinates were not yet received, or avoid suppressing re-request after StrictMode unmount.

## Verification
- Open `/s/:token?d=...` with granted geolocation under `npm run dev` and confirm `GPS Location Acquired` and the `PinPickerMap` appear automatically without clicking the manual fallback.
