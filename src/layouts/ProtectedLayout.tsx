import { useState, useEffect } from 'react'
import { Outlet, Navigate, useNavigate } from 'react-router-dom'
import { Shield, Info } from 'lucide-react'
import { Sidebar } from '../components/layout/Sidebar'
import { TopNav } from '../components/layout/TopNav'
import { useAuth } from '../hooks/useAuth'
import { subscribeToLocationReports, getInitialStarterReports } from '../services/reports/reportService'
import { subscribeToElderlyList, getLocalElderlyRecords } from '../services/elderly/elderlyService'
import { getActivePendingReports } from '../utils/reportVisibility'
import type { ElderlyProfile, LocationReport } from '../types'

export function ProtectedLayout() {
  const { user, isDemoMode, loading, logout } = useAuth()
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [reports, setReports] = useState<LocationReport[]>(() =>
    isDemoMode ? getInitialStarterReports() : [],
  )
  const [elderlyList, setElderlyList] = useState<ElderlyProfile[]>(() =>
    isDemoMode ? getLocalElderlyRecords() : [],
  )
  const navigate = useNavigate()

  useEffect(() => {
    if (!user) return
    const unsubscribeReports = subscribeToLocationReports(
      (liveReports) => {
        setReports(liveReports)
      },
      (error) => {
        console.warn('Layout reports subscription notice:', error)
      },
      undefined,
      user.uid,
      isDemoMode,
    )
    const unsubscribeElderly = subscribeToElderlyList(
      (profiles) => {
        setElderlyList(profiles)
      },
      (error) => {
        console.warn('Layout elderly subscription notice:', error)
      },
      user.uid,
      isDemoMode,
    )
    return () => {
      unsubscribeReports()
      unsubscribeElderly()
    }
  }, [user, isDemoMode])

  // Handle Firebase initial auth state loading
  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <div className="flex flex-col items-center gap-3">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-primary text-primary-foreground shadow-md animate-pulse">
            <Shield className="h-6 w-6" />
          </div>
          <div className="flex items-center gap-2 text-xs text-muted-foreground font-medium">
            <svg
              className="animate-spin h-3.5 w-3.5 text-primary"
              xmlns="http://www.w3.org/2000/svg"
              fill="none"
              viewBox="0 0 24 24"
            >
              <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
              <path
                className="opacity-75"
                fill="currentColor"
                d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
              />
            </svg>
            <span>Verifying SafeTrack session...</span>
          </div>
        </div>
      </div>
    )
  }

  // Not authenticated
  if (!user) {
    return <Navigate to="/login" replace />
  }

  const pendingReportsCount = getActivePendingReports(reports, elderlyList).length

  const handleLogout = async () => {
    await logout()
    navigate('/login')
  }

  return (
    <div className="flex min-h-screen bg-background">
      <Sidebar
        isOpen={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
        pendingReportsCount={pendingReportsCount}
        onLogout={handleLogout}
        user={user}
      />

      <div className="flex flex-1 flex-col overflow-hidden">
        <TopNav
          onOpenSidebar={() => setSidebarOpen(true)}
          pendingReportsCount={pendingReportsCount}
        />
        <main className="flex-1 overflow-y-auto p-4 md:p-8">
          {isDemoMode && (
            <div
              role="status"
              className="mb-4 max-w-7xl mx-auto rounded-xl border border-amber-300 dark:border-amber-900 bg-amber-50 dark:bg-amber-950/40 px-3.5 py-2.5 text-xs text-amber-900 dark:text-amber-200 flex items-center gap-2"
            >
              <Info className="w-4 h-4 text-amber-600 shrink-0" />
              <span>
                <strong>Local Preview Mode:</strong> Changes and mock alerts stay in this browser
                only. Sign in with an authorized caregiver account to receive real-time phone QR
                location reports across devices.
              </span>
            </div>
          )}
          <Outlet />
        </main>
      </div>
    </div>
  )
}
