import { Routes, Route, Navigate } from 'react-router-dom'
import { ProtectedLayout } from '../layouts/ProtectedLayout'
import { PublicLayout } from '../layouts/PublicLayout'
import { LoginPage } from '../pages/auth/LoginPage'
import { DashboardPage } from '../pages/dashboard/DashboardPage'
import { ElderlyListPage } from '../pages/elderly/ElderlyListPage'
import { QrManagementPage } from '../pages/qr/QrManagementPage'
import { ReportsPage } from '../pages/reports/ReportsPage'
import { FinderLandingPage } from '../pages/public/FinderLandingPage'

export function AppRoutes() {
  return (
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
  )
}
