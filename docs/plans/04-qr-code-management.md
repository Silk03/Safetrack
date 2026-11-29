# Module 04: QR Code & Identification Bracelet Management

## Status: COMPLETED (Phase 4)

### Objective
Provide caregivers with tools to generate, inspect, export, print, and revoke emergency QR identification codes for bracelets, wallet cards, and clothing tags.

---

### Step-by-Step Implementation Tasks

#### Task 4.1: Live QR Token Management Interface
- [x] Connect `src/pages/qr/QrManagementPage.tsx` to live Firestore records.
- [x] Render dynamic vector QR codes using `qrcode.react` with the public URL:
  `https://<domain>/s/{qrToken}`.
- [x] Display QR code status (`active` vs `deactivated`) with clear visual distinction.

#### Task 4.2: Export & Download Utilities
- [x] Implement SVG download utility with senior's name in filename (`SafeTrack-QR-{Name}.svg`).
- [x] Add high-resolution PNG download option (rendered via HTML5 canvas) suitable for physical print shops.

#### Task 4.3: Printable Identification Card & Wristband Template
- [x] Enhance printable modal with standard physical dimensions:
  - Wallet Card (85.6mm × 53.98mm / CR80 standard)
  - Wristband Tag (compact 25mm × 25mm QR square)
- [x] Include high-contrast text: "SafeTrack Emergency ID", Senior Name, Emergency Contact, and Call-to-Action for finders.
- [x] Configure CSS print media queries (`@media print`) for clean print layouts without browser headers or margins.

#### Task 4.4: Token Revocation & Replacement Workflow
- [x] When a bracelet is lost or compromised:
  - Generate a new unguessable token (`generateSecureQrToken()`).
  - Update the private elderly record with the new token.
  - Revoke the old token in `public_profiles` (`qrStatus: 'deactivated'`).
  - Create the new `public_profiles` projection document.
- [x] Invalidate cached public routes.

---

### Verification & Acceptance Criteria
1. Generated QR code correctly decodes to the exact public URL when scanned with a real mobile camera.
2. SVG and PNG downloads trigger cleanly in the browser.
3. Print preview opens standard OS print dialog formatted as an emergency ID badge.
4. Replacing a token revokes the old URL and activates the new one without deleting the senior's historical profile.
