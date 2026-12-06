# Bug 04: Report Status Action Buttons Stay Disabled (~2.5s+) During Sequential Updates

> **Important:** Read the `.agents/rules/` folder (`PROJECT_STRUCTURE.md`, `theme.md`, `problem-solving.md`, `code-review.md`) first before making any move.

- **Severity:** Medium
- **Status:** Open
- **Affected Files:**
  - `src/pages/reports/ReportsPage.tsx` (lines 105–155, 399–412, 500–530)
  - `src/services/reports/reportService.ts` (lines 318–380)

## Symptom
On `/reports`, clicking **Mark Contacted** disables **all** `Mark Contacted` and `Resolve` buttons across the page for ~2.5 seconds (until the Firestore `updateDoc` timeout completes), blocking immediate follow-up clicks such as clicking **Resolve** right after **Mark Contacted**.

## Root Cause
1. `ReportsPage.tsx` uses a single boolean `isUpdatingStatus` (`const [isUpdatingStatus, setIsUpdatingStatus] = useState(false)`) passed to `disabled={isUpdatingStatus}` on every status button in both the list rows and the details modal.
2. `handleUpdateStatus` awaits `Promise.race([updateReportStatusInFirestore(...), 2500ms timeout])` before clearing `isUpdatingStatus`.
3. When Firestore is offline or unauthenticated (e.g., Demo Caregiver without Firebase auth), `updateReportStatusInFirestore` waits on its internal 2.5s `Promise.race`, keeping UI buttons disabled even though local storage and `/api/reports` already persisted the update in milliseconds.

## Reproduction
1. Log in as Demo Caregiver and navigate to `/reports`.
2. Click **Mark Contacted** on a pending report, then immediately try clicking **Resolve** on that report (or any other report).
3. Observe the button is `disabled` for ~2.5 seconds.

## Proposed Fix
1. Track updating state per report ID (`updatingReportIds: Set<string>`) instead of a single page-wide boolean, or perform the local + `/api/reports` update immediately and sync Firestore `updateDoc` without blocking the UI buttons for 2.5 seconds (catching/logging errors asynchronously after optimistic + local persistence succeeds).
2. Add a quick check for `auth.currentUser` before waiting 2.5s on authenticated-only Firestore `updateDoc` calls.

## Verification
- Click **Mark Contacted** and immediately click **Resolve** on `/reports`; both transitions should apply without a 2.5-second UI lockout.
