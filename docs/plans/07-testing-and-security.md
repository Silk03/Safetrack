# Module 07: Testing & Security Review

## Status: PENDING (Phase 7)

### Objective
Conduct rigorous security audits, Firestore rules testing, privacy compliance checks, real smartphone scanning verification, and WCAG 2.2 AA accessibility evaluations.

---

### Step-by-Step Implementation Tasks

#### Task 7.1: Firestore Security Rules Verification
- [ ] Test that unauthenticated users cannot read `/elderly` or `/caregivers`.
- [ ] Test that public finders can only read `/public_profiles/{qrToken}` by exact token lookup (cannot list all tokens).
- [ ] Test that public finders can create a report in `/location_reports` only with valid schema (required fields, valid coordinates, pending status).
- [ ] Test that finders cannot update or delete any existing location reports.
- [ ] Test that only authenticated caregivers can update report statuses or delete records.

#### Task 7.2: Data Privacy & Compliance Review
- [ ] Verify that no private PII (such as full private address or caregiver email) leaks through network payloads in public views.
- [ ] Audit compliance with the Philippines Data Privacy Act of 2012 (RA 10173) and sensitive personal information standards.
- [ ] Verify that dummy data used during development is purged before production.

#### Task 7.3: Mobile Device & QR Scanning Testing
- [ ] Test scanning generated QR codes using iOS Camera and Android Google Lens.
- [ ] Test across mobile browsers: Safari (iOS), Chrome (Android), Samsung Internet.
- [ ] Verify Geolocation API prompts and accuracy across GPS-enabled devices.
- [ ] Verify behavior when GPS is turned off or permission is blocked.

#### Task 7.4: Accessibility & Theme Audit (WCAG 2.2 AA)
- [ ] Verify color contrast ratios meet minimum 4.5:1 for normal text and 3:1 for large text.
- [ ] Ensure all interactive buttons and tap targets meet minimum 44px × 44px sizing.
- [ ] Verify screen reader labels (`aria-label`, `aria-describedby`) on forms, modals, and map markers.
- [ ] Verify full keyboard navigability (Tab, Enter, Escape key to close modals).

---

### Verification & Acceptance Criteria
1. Automated and manual security checks pass with zero unauthorized data access.
2. QR code correctly opens the mobile assistance page across both iOS and Android.
3. No console warnings or WCAG 2.2 AA contrast violations.
