# Module 03: Elderly Profile Management & Firestore Integration

## Status: COMPLETED

### Objective
Transition the Elderly Registry from mock data to live Cloud Firestore. Enable caregivers to register seniors, manage confidential information, search and filter records, and automatically sync public assistance projections.

---

### Architecture & Data Strategy

#### 1. Private Collection: `/elderly/{elderlyId}`
Contains full confidential records accessible **strictly to authenticated caregivers**:
```typescript
interface ElderlyProfile {
  id: string                     // Firestore auto-generated document ID
  caregiverId: string            // UID of the caregiver who registered the senior
  fullName: string               // Senior's full legal/preferred name
  dateOfBirth: string            // ISO YYYY-MM-DD
  gender: 'Male' | 'Female' | 'Other'
  photoUrl?: string              // Image URL or placeholder
  privateAddress: string         // CONFIDENTIAL - Never shown publicly
  emergencyContactName: string   // Primary contact person
  emergencyContactPhone: string  // Primary telephone number
  assistanceInstructions: string // Guidance for finders
  safetyNotes?: string           // Medical conditions, allergies, dementia stage
  qrToken: string                // Cryptographically secure unguessable token
  qrStatus: 'active' | 'deactivated'
  createdAt: string              // ISO timestamp
  updatedAt: string              // ISO timestamp
}
```

#### 2. Public Projection Collection: `/public_profiles/{qrToken}`
Publicly accessible projection keyed by `qrToken` for fast, privacy-safe finder resolution:
```typescript
interface PublicElderlyView {
  fullName: string
  photoUrl?: string
  emergencyContactName: string
  emergencyContactPhone: string
  assistanceInstructions: string
  qrStatus: 'active' | 'deactivated'
}
```

---

### Step-by-Step Implementation Tasks

#### Task 3.1: Connect Elderly Registry Page to Live Firestore
- [x] In `src/pages/elderly/ElderlyListPage.tsx`, replaced mock data with real-time `subscribeToElderlyList` listener (`onSnapshot`).
- [x] Added loading skeleton cards and Firestore error state banner.
- [x] Handled empty state with onboarding CTA and a "Load Starter Seniors" seed button.

#### Task 3.2: Wire Registration Form with Live Atomic Write
- [x] In the registration modal, integrated `createElderlyProfile` with `writeBatch` atomic commit.
- [x] Generated unguessable token (`generateSecureQrToken()`) upon submission.
- [x] Wrote document to `/elderly` and public projection to `/public_profiles/{qrToken}` atomically.
- [x] Added real-time submission progress and toast feedback.

#### Task 3.3: Implement Search, Filter, and Age Calculation
- [x] Client-side filtering by name, emergency contact, or phone number.
- [x] Accurate age calculation derived from `dateOfBirth`.
- [x] Direct `tel:` link on emergency contact phone for one-tap calling.

#### Task 3.4: Implement Edit Profile & Deactivation
- [x] Implemented Edit modal allowing caregivers to update contact numbers, instructions, and safety notes.
- [x] Automatically synchronized public fields to `/public_profiles/{qrToken}` via `writeBatch`.
- [x] Implemented Archive/Delete modal with confirmation dialog.

#### Task 3.5: Dashboard Integration
- [x] Updated `src/pages/dashboard/DashboardPage.tsx` and `src/pages/qr/QrManagementPage.tsx` to subscribe to live Firestore records.

---

### Verification & Acceptance Criteria
1. Submitting the registration form writes to both `elderly` and `public_profiles` in Cloud Firestore atomically.
2. The newly registered senior immediately appears in the Elderly Registry, QR manager, and Dashboard without page reload.
3. Private address and medical notes are never present in the `public_profiles` document.
4. Searching and status filters operate smoothly.
5. Editing a senior's phone number updates both Firestore documents simultaneously.
4. Searching and status filters work smoothly without lag.
5. Editing a senior's phone number updates both Firestore documents.
