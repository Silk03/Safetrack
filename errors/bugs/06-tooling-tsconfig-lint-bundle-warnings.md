# Bug 06: Tooling Warnings (`tsconfig` Coverage of Tests, `oxlint` Fast-Refresh, and Bundle Size)

> **Important:** Read the `.agents/rules/` folder (`PROJECT_STRUCTURE.md`, `theme.md`, `problem-solving.md`, `code-review.md`) first before making any move.

- **Severity:** Low
- **Status:** Open
- **Affected Files:**
  - `tsconfig.json` (lines 1–7)
  - `tests/security-audit.spec.ts` (lines 2, 69)
  - `src/context/AuthContext.tsx` (line 126)
  - `src/context/ThemeContext.tsx` (line 80)
  - `vite.config.ts` / build chunking

## Symptoms
1. **TypeScript test coverage gap:** `tsconfig.json` only references `tsconfig.app.json` (`src`) and `tsconfig.node.json` (`vite.config.ts`), leaving `tests/` unchecked by `tsc -b`. Running strict `tsc --noEmit` with `--moduleResolution nodenext` on `tests/` reports 2 errors in `tests/security-audit.spec.ts`:
   - Line 2: `TS2835` extensionless relative import `../src/utils/mockData`
   - Line 69: `TS7006` implicit `any` on callback parameter `e`
2. **Lint warnings (`npm run lint` / `oxlint`):**
   - `react(only-export-components)` warning in `src/context/AuthContext.tsx:126` (`useAuth`)
   - `react(only-export-components)` warning in `src/context/ThemeContext.tsx:80` (`useTheme`)
3. **Vite build chunk warning (`npm run build`):**
   - `dist/assets/index-*.js` is ~1.35 MB (> 500 kB Vite chunk warning).

## Proposed Fix
1. Add a `tsconfig.tests.json` (or include `tests/` in typechecking) and add explicit typing in `tests/security-audit.spec.ts:69` (`(e: ElderlyProfile) => ...` or typed array) + compatible moduleResolution settings for tests.
2. Move `useAuth` and `useTheme` hooks (or context objects) into `src/hooks/` or separate files so `AuthContext.tsx` and `ThemeContext.tsx` only export React components (`0` lint warnings).
3. Use `React.lazy` route-level code splitting in `AppRoutes.tsx` or `build.rolldownOptions.output.codeSplitting` in `vite.config.ts` to keep initial chunks under 500 kB.

## Verification
- `npm run lint` passes with 0 errors and 0 warnings.
- `npx tsc -b --noEmit` covers `src/`, `vite.config.ts`, and `tests/` with 0 errors.
- `npm run build` completes without chunk-size warnings.
