---
description: Enforce SafeTrack UI design system, accessibility, and theme tokens
trigger: always_on
---

# SafeTrack Theme and Design System Requirements

SafeTrack is a safety-critical elderly identification and assistance application. The user interface must feel **trustworthy, calm, accessible, and crystal-clear**.

## Semantic Token Guidelines

All styling must adhere to the semantic design token architecture configured in `src/styles/globals.css` and Tailwind classes.

### Never:
- No hardcoded raw hex colors (`#1e293b`), arbitrary `rgb()`, or inline color styles inside `.tsx` components.
- No uncoordinated Tailwind palette colors (e.g. avoid mixing `text-purple-600` or random one-off colors).
- Never rely on color alone to indicate status: always pair color indicators with clear text labels and icons.
- Avoid decorative "glow blobs", heavy dark gradients, or flashy micro-animations that detract from clarity and readability.

### Token Mapping:
| Purpose | Semantic Class | Notes |
|---|---|---|
| Page Canvas | `bg-background` | Crisp, clean, distraction-free |
| Card & Modal Surface | `bg-card text-card-foreground` | Subtle border `border-border`, soft shadow `shadow-sm` |
| Primary Actions | `bg-primary text-primary-foreground` | Trustworthy deep clinical/safety blue |
| Secondary Actions | `bg-secondary text-secondary-foreground` | Soft slate/neutral tone |
| Destructive / Urgent | `bg-destructive text-destructive-foreground` | Clear emergency signal (pending alerts) |
| Success / Resolved | `text-emerald-700 bg-emerald-50 dark:text-emerald-400 dark:bg-emerald-950/40` | Resolved status / active QR status |
| Warning / Contacted | `text-amber-700 bg-amber-50 dark:text-amber-400 dark:bg-amber-950/40` | In-progress / action required |
| Subdued Text | `text-muted-foreground` | Readable neutral tone adhering to WCAG AA |
| Borders & Dividers | `border-border` | Subtle and consistent border styling |

## Accessibility & Elderly-First Design

1. **Touch Targets**: Minimum 44x44px for all interactive elements (buttons, inputs, call links).
2. **Typography**: Clean, highly readable sans-serif (Inter). Headings must be bold and hierarchical (`h1` to `h4`).
3. **Emergency Quick-Actions**: The public finder page must emphasize two primary actions above the fold:
   - **Call Caregiver** (high-contrast prominent button with telephone icon)
   - **Share Found Location** (clear GPS reporting button with immediate visual feedback)
4. **States**: Every interactive component must handle:
   - Loading state (spinners/skeletons)
   - Empty state (informative text + icon + call to action)
   - Error state (clear, non-blaming message)
   - Success state (toast or banner confirmation)
