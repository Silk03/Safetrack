# Module 03: Elderly Profile Management & Firestore Integration

## Status: UP NEXT (Phase 3)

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
- [ ] In `src/pages/elderly/ElderlyListPage.tsx`, replace `MOCK_ELDERLY_PROFILES` state with real Firestore subscription / query (`getElderlyList` and `onSnapshot`).
- [ ] Add loading skeletons and error state banners while fetching from Firestore.
- [ ] Handle empty states gracefully with an onboarding CTA to register the first senior.

#### Task 3.2: Wire Registration Form with Live Atomic Write
- [ ] In the registration modal, integrate `createElderlyProfile` from `src/services/elderly/elderlyService.ts`.
- [ ] Generate an unguessable token (`generateSecureQrToken()`) upon submission.
- [ ] Write the document to `elderly` and write the public projection to `public_profiles/{qrToken}` atomically (batch write).
- [ ] Display real-time submission progress and toast feedback upon success.

#### Task 3.3: Implement Search, Filter, and Age Calculation
- [ ] Client-side filtering by name, emergency contact, or status (`all`, `active`, `deactivated`).
- [ ] Accurate age calculation derived from `dateOfBirth`.
- [ ] Direct `tel:` link on emergency contact phone for one-tap caregiver calling.

#### Task 3.4: Implement Edit Profile & Deactivation
- [ ] Allow caregivers to edit contact numbers, assistance instructions, and safety notes.
- [ ] Automatically sync any changes to `public_profiles/{qrToken}` so finders always see updated information.
- [ ] Implement archive/deactivate toggle (`qrStatus: 'deactivated'`).

#### Task 3.5: Dashboard Integration
- [ ] Update `src/pages/dashboard/DashboardPage.tsx` metrics to reflect real live senior counts and active bracelet tallies from Firestore.

---

### Verification & Acceptance Criteria
1. Submitting the registration form writes to both `elderly` and `public_profiles` in Cloud Firestore.
2. The newly registered senior immediately appears in the Elderly Registry table and on the Dashboard.
3. Private address and medical notes are never present in the `public_profiles` document.
4. Searching and status filters work smoothly without lag.
5. Editing a senior's phone number updates both Firestore documents.
