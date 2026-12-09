# Module 08: Deployment & Production Launch

## Status: PENDING (Phase 8)

### Objective
Deploy SafeTrack to Firebase Hosting, configure production domains, set up automated CI/CD deployment gates, and verify production QR workflows.

---

### Step-by-Step Implementation Tasks

#### Task 8.1: Firebase Hosting Setup
- [ ] Install Firebase CLI (`npm install -g firebase-tools` if not installed).
- [ ] Connect repository to project `safetrack-2e32f` (`firebase use safetrack-2e32f`).
- [ ] Verify `firebase.json` configuration:
  - Public directory pointing to `dist`
  - Single-Page Application (SPA) rewrites for all routes (`/**` &rarr; `/index.html`) so public QR URLs (`/s/:token`) resolve correctly on page refresh.

#### Task 8.2: Deploy Security Rules & Indexes
- [x] Deploy production Firestore security rules and indexes:
  ```bash
  firebase deploy --only firestore
  ```
- [x] Verify rules deployment in Firebase Console (rules released and both `caregiverId + createdAt` indexes listed for `safetrack-2e32f`).

#### Task 8.3: Production Build & Asset Optimization
- [ ] Configure production build environment variables.
- [ ] Execute production build: `npm run build`.
- [ ] Optimize chunk splitting in `vite.config.ts` if bundle size exceeds recommendations.
- [ ] Verify asset caching headers (`Cache-Control`) for static CSS/JS vs `index.html`.

#### Task 8.4: Live Production Verification
- [ ] Deploy hosting:
  ```bash
  firebase deploy --only hosting
  ```
- [ ] Access production URL: `https://safetrack-2e32f.web.app`.
- [ ] Perform live registration of a test senior.
- [ ] Print/scan real QR code on a smartphone and submit a real GPS found-location report.
- [ ] Confirm the caregiver dashboard updates instantly in production.

---

### Verification & Acceptance Criteria
1. Production web application accessible via HTTPS with valid SSL certificate.
2. Direct navigation to `/s/:token` URLs works without 404 errors.
3. Live Firestore reads and writes function securely according to security rules.
4. Caregiver onboarding and finder reporting flows work end-to-end on live mobile networks.
