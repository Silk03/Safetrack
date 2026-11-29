# Module 05: Public Finder Experience & Found-Location Reporting

## Status: COMPLETED (Phase 5)

### Objective
Provide a lightweight, fast-loading, mobile-first public webpage (`/s/:token`) that any smartphone user can access without downloading an app or logging in.

---

### Step-by-Step Implementation Tasks

#### Task 5.1: Live Public Profile Resolution
- [x] Connect `src/pages/public/FinderLandingPage.tsx` to query `public_profiles/{qrToken}` in Cloud Firestore.
- [x] If token is valid and active: Render sanitized public DTO (photo/placeholder, name, emergency contact, instructions).
- [x] If token is deactivated: Display clear notice that the bracelet was deactivated and provide fallback emergency contact info.
- [x] If token does not exist: Display helpful invalid QR screen with local emergency hotline guidance (911).

#### Task 5.2: Prominent Emergency Call Action
- [x] Position high-contrast "Call Caregiver Now" button above the fold.
- [x] Direct `tel:` link format ensuring one-tap dialing on mobile devices.
- [x] Minimum 48px touch target for ease of pressing in outdoor/stressful conditions.

#### Task 5.3: Browser Geolocation API Integration
- [x] Request browser location permission with informative pre-prompt explaining why location is needed.
- [x] Invoke `navigator.geolocation.getCurrentPosition` with `enableHighAccuracy: true` and 10s timeout.
- [x] Handle permission denials gracefully: explain how to proceed and encourage calling the caregiver instead.
- [x] Display captured precision (e.g. "Accurate to within ~8 meters").

#### Task 5.4: Found-Location Report Submission
- [x] Allow finder to enter an optional note (e.g. "Resting at corner cafe, gave her a glass of water").
- [x] Submit payload to `/location_reports` in Cloud Firestore via `submitFoundLocationReport`:
  - `elderlyId` / `elderlyName`
  - `qrToken`
  - `latitude`, `longitude`, `accuracy`
  - `finderMessage`
  - `status: 'pending'`
  - `createdAt: ISO string`
- [x] Display reassuring confirmation banner once transmitted.

---

### Verification & Acceptance Criteria
1. Public page loads in under 1 second on 3G/4G mobile connections.
2. Zero confidential data (home address, caregiver email, medical history) is sent in the network response.
3. Denying location permission does not crash the page and still permits calling the caregiver.
4. Submitting a location report successfully creates a pending record in Firestore.
