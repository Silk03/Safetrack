import { useState } from 'react'
import { Outlet, Navigate, useNavigate } from 'react-router-dom'
import { Sidebar } from '../components/layout/Sidebar'
import { TopNav } from '../components/layout/TopNav'
import { useAuth } from '../context/AuthContext'
import { MOCK_LOCATION_REPORTS } from '../utils/mockData'

export function ProtectedLayout() {
  const { user, logout } = useAuth()
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const navigate = useNavigate()

  if (!user) {
    return <Navigate to="/login" replace />
  }

  const pendingReportsCount = MOCK_LOCATION_REPORTS.filter((r) => r.status === 'pending').length

  const handleLogout = () => {
    logout()
    navigate('/login')
  }

  return (
    <div className="flex min-h-screen bg-background">
      <Sidebar
        isOpen={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
        pendingReportsCount={pendingReportsCount}
        onLogout={handleLogout}
      />

      <div className="flex flex-1 flex-col overflow-hidden">
        <TopNav
          onOpenSidebar={() => setSidebarOpen(true)}
          pendingReportsCount={pendingReportsCount}
        />
        <main className="flex-1 overflow-y-auto p-4 md:p-8">
          <Outlet />
        </main>
      </div>
    </div>
  )
}
