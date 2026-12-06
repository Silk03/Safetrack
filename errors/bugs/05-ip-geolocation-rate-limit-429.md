# Bug 05: IP Geolocation Fallback (`ipwho.is`) Returns HTTP 429 Rate Limit

> **Important:** Read the `.agents/rules/` folder (`PROJECT_STRUCTURE.md`, `theme.md`, `problem-solving.md`, `code-review.md`) first before making any move.

- **Severity:** Low
- **Status:** Open
- **Affected Files:**
  - `src/hooks/useGeolocation.ts` (lines 254–303)

## Symptom
When a finder clicks **Or Pin Your Exact Spot Manually on Map**, the call to `https://ipwho.is/` can fail with:
- `HTTP 429 https://ipwho.is/`
- `console.error: Failed to load resource: the server responded with a status of 429 ()`

## Root Cause
`seedManualPinFromRegion` (`src/hooks/useGeolocation.ts`, line 269) unconditionally fetches `https://ipwho.is/` on every click without caching the region lookup or rate-limit backoff. Under repeated requests or shared IPs, `ipwho.is` responds with HTTP `429 Too Many Requests`.

Although the `catch` block gracefully falls back to `DEFAULT_FALLBACK_CENTER` (`[14.8358, 120.8142]`), the failed request still triggers a `429` network/console error.

## Reproduction
1. Open `/s/:token` and click **Or Pin Your Exact Spot Manually on Map** multiple times (or from a rate-limited IP).
2. Check DevTools Console/Network for `HTTP 429` from `https://ipwho.is/`.

## Proposed Fix
- Cache successful IP region lookups in `sessionStorage` (with a short TTL, e.g., 15–30 minutes) and skip re-fetching if rate-limited (`429`) during the session.
- Alternatively, only call the IP geolocation lookup when explicitly needed or provide a silent fallback without repeated uncached fetches.

## Verification
- Trigger **Or Pin Your Exact Spot Manually on Map** repeatedly and verify no repeated `ipwho.is` calls or `429` errors occur.
