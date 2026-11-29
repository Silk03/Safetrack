# Module 06: Location Reports & Interactive Map

## Status: PENDING (Phase 6)

### Objective
Allow caregivers to monitor incoming found-location reports in real time, inspect GPS coordinates on an interactive Leaflet/OSM map, view timestamps, and manage report resolutions.

---

### Step-by-Step Implementation Tasks

#### Task 6.1: Real-Time Firestore Report Subscription
- [ ] In `src/services/reports/reportService.ts`, connect `subscribeToLocationReports` with `onSnapshot` listening to `/location_reports`.
- [ ] Connect `src/pages/reports/ReportsPage.tsx` and `DashboardPage.tsx` to live reports state.
- [ ] Play a subtle audio chime or visual alert when a new pending report arrives.

#### Task 6.2: Leaflet & OpenStreetMap Live Visualization
- [ ] Render all active report coordinates on the Leaflet map with custom status markers:
  - Red pulsing pin = Pending (Action Required)
  - Amber pin = Contacted (Caregiver engaged)
  - Emerald pin = Resolved (Senior safely assisted)
- [ ] Marker click opens info popup with senior name, timestamp, finder message, and external map link.
- [ ] Auto-center map bounds to encompass all active reports.

#### Task 6.3: Incident Lifecycle & Status Transitions
- [ ] Allow caregiver to transition report statuses:
  - `pending` &rarr; `contacted`: Caregiver called finder or responder.
  - `contacted` &rarr; `resolved`: Senior safely reached and returned home.
- [ ] When status is set to `resolved`, automatically record `resolvedAt` timestamp.
- [ ] Update badge counters across the sidebar and dashboard in real time.

#### Task 6.4: External Navigation & Coordination Deep Links
- [ ] Add one-click "Navigate with Google Maps" deep-link:
  `https://www.google.com/maps?q={lat},{lng}`
- [ ] Add one-click "Open in Waze" link:
  `https://waze.com/ul?ll={lat},{lng}&navigate=yes`

---

### Verification & Acceptance Criteria
1. Submitting a report from the public finder page instantly updates the caregiver dashboard map and list without page refresh.
2. Clicking a report pin centers the map and displays the finder note and senior details.
3. Updating report status persists to Firestore and updates badge counters immediately.
4. Google Maps link correctly opens external navigation pointing to the reported latitude and longitude.
