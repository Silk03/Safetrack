# SafeTrack: Module-by-Module Implementation Plan

This directory contains the detailed, phased execution plan for **SafeTrack** — an emergency QR identification, assistance, and found-location reporting web application for elderly individuals with dementia or cognitive impairment.

---

## Architecture Principles
1. **Audience Separation**: Caregivers access protected administrative portals (`/dashboard`, `/elderly`, `/qr`, `/reports`); Finders access lightweight, mobile-first public pages (`/s/:token`).
2. **Privacy by Design**: Private elderly records (home address, medical history, caregiver credentials) are stored in secure Firestore collections and NEVER exposed on the public QR view.
3. **Unguessable Tokens**: Public URLs use cryptographically random tokens (`/s/st-tok-...`) instead of sequential or database IDs.
4. **Found-Location Reporting**: Transmits a single, permissioned GPS coordinate pin when a finder reports locating an elderly person (no continuous background tracking).

---

## Roadmap & Module Index

| # | Module Plan | Scope | Status |
|---|---|---|:---:|
| **01** | [Foundation & UI Design](01-foundation-and-ui.md) | React, Vite, TS, Tailwind v4 semantic tokens, responsive layout, mock UI | **COMPLETED** |
| **02** | [Firebase Authentication](02-firebase-authentication.md) | Firebase SDK setup, Auth service, login/registration, route guards | **COMPLETED** |
| **03** | [Elderly Management](03-elderly-management.md) | Firestore CRUD, registration form, live search/filtering, profile modal | **COMPLETED** |
| **04** | [QR Code Management](04-qr-code-management.md) | Dynamic SVG QR generation, download, print cards, token replacement | **COMPLETED** |
| **05** | [Public Finder Experience](05-public-finder-experience.md) | `/s/:token` route, sanitized DTO, emergency call link, GPS reporting | **COMPLETED** |
| **06** | [Location Reports & Live Map](06-location-reports-and-map.md) | Firestore report listener, Leaflet map markers, status updates | **COMPLETED** |
| **07** | [Testing & Security Review](07-testing-and-security.md) | Rules validation, mobile camera scan tests, privacy & WCAG AA audit | **COMPLETED** |
| **08** | [Deployment & Launch](08-deployment-and-launch.md) | Firebase Hosting, SPA rewrite configuration, production launch guide | **UP NEXT** |

---

## Step-by-Step Execution Rules
- Every module has explicit **Input Prerequisites**, **Implementation Tasks**, **Data Models**, and **Verification Criteria**.
- Modules must be built and verified sequentially before proceeding to the next.
- No dummy data should remain in active Firestore production pipelines once a module is integrated.
- Code quality and WCAG 2.2 AA accessibility standards must be verified at every phase.
