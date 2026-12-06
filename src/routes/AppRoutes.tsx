import { lazy, Suspense } from 'react'
import { Routes, Route, Navigate } from 'react-router-dom'
import { ProtectedLayout } from '../layouts/ProtectedLayout'
import { PublicLayout } from '../layouts/PublicLayout'

const LoginPage = lazy(() =>
  import('../pages/auth/LoginPage').then((m) => ({ default: m.LoginPage })),
)
const DashboardPage = lazy(() =>
  import('../pages/dashboard/DashboardPage').then((m) => ({ default: m.DashboardPage })),
)
const ElderlyListPage = lazy(() =>
  import('../pages/elderly/ElderlyListPage').then((m) => ({ default: m.ElderlyListPage })),
)
const QrManagementPage = lazy(() =>
  import('../pages/qr/QrManagementPage').then((m) => ({ default: m.QrManagementPage })),
)
const ReportsPage = lazy(() =>
  import('../pages/reports/ReportsPage').then((m) => ({ default: m.ReportsPage })),
)
const FinderLandingPage = lazy(() =>
  import('../pages/public/FinderLandingPage').then((m) => ({ default: m.FinderLandingPage })),
)

const routeFallback = (
  <div
    role="status"
    aria-live="polite"
    className="flex min-h-[50vh] items-center justify-center p-6 text-sm text-muted-foreground"
  >
    <div className="flex flex-col items-center gap-3">
      <div className="h-7 w-7 animate-spin rounded-full border-4 border-primary border-t-transparent" />
      <span>Loading SafeTrack...</span>
    </div>
  </div>
)

export function AppRoutes() {
  return (
    <Suspense fallback={routeFallback}>
      <Routes>
        {/* Auth Route */}
        <Route path="/login" element={<LoginPage />} />

        {/* Public Finder Route */}
        <Route element={<PublicLayout />}>
          <Route path="/s/:token" element={<FinderLandingPage />} />
        </Route>

        {/* Protected Caregiver Routes */}
        <Route element={<ProtectedLayout />}>
          <Route path="/dashboard" element={<DashboardPage />} />
          <Route path="/elderly" element={<ElderlyListPage />} />
          <Route path="/qr" element={<QrManagementPage />} />
          <Route path="/reports" element={<ReportsPage />} />
          <Route path="/" element={<Navigate to="/dashboard" replace />} />
        </Route>

        {/* Fallback */}
        <Route path="*" element={<Navigate to="/dashboard" replace />} />
      </Routes>
    </Suspense>
  )
}
