---
description: Enforce SafeTrack project structure and file placement conventions
trigger: always_on
---

# SafeTrack Project Structure Requirements

SafeTrack uses a modular, domain-driven structure optimized for React + TypeScript + Vite and Firebase (Auth, Firestore, Hosting).
Always follow the folder conventions below. Do not invent unnecessary top-level directories.

## Directory Structure

```text
src/
├── assets/          # Static assets (logos, illustrations, placeholder images)
├── components/      # Reusable UI & domain-specific components
│   ├── ui/          # Core reusable primitives (Button, Card, Input, Modal, Badge, etc.)
│   ├── layout/      # Shell layouts (Sidebar, TopNav, AppLayout, PublicLayout)
│   ├── dashboard/   # Dashboard widgets, stats summary, urgent report alerts
│   ├── elderly/     # Elderly profile cards, forms, search filters
│   ├── qr/          # QR code visualizers, print cards, download utilities
│   ├── reports/     # Location report tables, status badges, timeline
│   └── map/         # Leaflet/OpenStreetMap interactive maps and markers
├── pages/           # Route-level page components
│   ├── auth/        # Login and password recovery pages
│   ├── dashboard/   # Main caregiver dashboard page
│   ├── elderly/     # Elderly registry list, registration, and details
│   ├── qr/          # QR code management & batch actions
│   ├── reports/     # Detailed location reports and interactive map view
│   └── public/      # Public finder QR scan landing page (/s/:token)
├── layouts/         # Root route layout wrappers (ProtectedLayout, PublicLayout)
├── hooks/           # Custom reusable React hooks (useAuth, useGeolocation, etc.)
├── services/        # External services & data access layers
│   ├── firebase/    # Firebase SDK initialization & auth state
│   ├── elderly/     # Firestore CRUD for elderly profiles
│   ├── qr/          # QR token resolution, generation, status toggling
│   └── reports/     # Location reporting & caregiver notification services
├── types/           # Shared TypeScript interfaces & types (Elderly, Report, QR, User)
├── utils/           # Helper functions (date formatting, geo distance, token generator)
├── routes/          # React Router route definitions and route guards
├── schemas/         # Zod validation schemas for forms and data payloads
├── context/         # React Context providers (AuthContext, ToastContext)
└── styles/          # Tailwind setup and semantic CSS token definitions
```

## Placement Rules

1. **Audience Separation**:
   - Caregiver/Admin features belong under protected layouts (`layouts/ProtectedLayout.tsx`).
   - Finder/Public features belong under lightweight, mobile-first public routes (`pages/public/` and `layouts/PublicLayout.tsx`).
   - Never import caregiver management services or admin actions into public finder pages.
2. **Data & Security**:
   - Public QR routes fetch only limited public info (name, photo/placeholder, emergency contact, instructions). Full addresses, medical records, and account credentials must never be passed to public views.
   - Use random, cryptographically secure unguessable tokens for public QR URLs (`/s/:token`).
3. **Components & Modularity**:
   - Atomic primitives go into `components/ui/`.
   - Feature-specific UI goes into `components/<feature>/`.
   - Pages in `pages/` remain high-level orchestrators that compose feature components.
