import { NavLink } from 'react-router-dom'
import { Shield, LayoutDashboard, Users, QrCode, MapPin, ExternalLink, LogOut } from 'lucide-react'
import { cn } from '../../utils/cn'
import { ThemeToggle } from '../ui/ThemeToggle'
import type { CaregiverUser } from '../../types'

interface SidebarProps {
  isOpen: boolean
  onClose: () => void
  pendingReportsCount?: number
  onLogout?: () => void
  user?: CaregiverUser | null
}

export function Sidebar({ isOpen, onClose, pendingReportsCount = 1, onLogout, user }: SidebarProps) {
  const displayName = user?.displayName || 'Caregiver'
  const email = user?.email || 'caregiver@safetrack.org'
  const initials = displayName
    .split(' ')
    .map((n) => n[0])
    .join('')
    .slice(0, 2)
    .toUpperCase() || 'CG'

  const navItems = [
    { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { to: '/elderly', label: 'Elderly Registry', icon: Users },
    { to: '/qr', label: 'QR Management', icon: QrCode },
    {
      to: '/reports',
      label: 'Location Reports',
      icon: MapPin,
      badge: pendingReportsCount > 0 ? pendingReportsCount : null,
    },
  ]

  return (
    <>
      {/* Mobile Backdrop */}
      {isOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/60 backdrop-blur-xs md:hidden"
          onClick={onClose}
          aria-hidden="true"
        />
      )}

      {/* Sidebar Container */}
      <aside
        className={cn(
          'fixed inset-y-0 left-0 z-50 flex w-64 flex-col border-r border-border bg-card transition-transform duration-200 ease-in-out md:sticky md:top-0 md:h-screen md:shrink-0 md:translate-x-0',
          isOpen ? 'translate-x-0' : '-translate-x-full',
        )}
      >
        {/* Brand Header */}
        <div className="flex h-16 items-center gap-3 border-b border-border px-6">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary text-primary-foreground shadow-xs">
            <Shield className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-base font-bold tracking-tight text-foreground">SafeTrack</h1>
            <p className="text-[11px] text-muted-foreground font-medium">Caregiver Portal</p>
          </div>
        </div>

        {/* Navigation Items */}
        <div className="flex-1 overflow-y-auto px-4 py-5 space-y-1">
          <div className="px-2 mb-2 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
            Navigation
          </div>
          {navItems.map((item) => {
            const Icon = item.icon
            return (
              <NavLink
                key={item.to}
                to={item.to}
                onClick={onClose}
                className={({ isActive }) =>
                  cn(
                    'flex items-center justify-between rounded-lg px-3.5 py-2.5 text-sm font-medium transition-colors min-h-[44px]',
                    isActive
                      ? 'bg-primary/10 text-primary font-semibold'
                      : 'text-muted-foreground hover:bg-muted hover:text-foreground',
                  )
                }
              >
                <div className="flex items-center gap-3">
                  <Icon className="h-4 w-4 shrink-0" />
                  <span>{item.label}</span>
                </div>
                {item.badge !== null && item.badge !== undefined && (
                  <span className="flex h-5 w-5 items-center justify-center rounded-full bg-destructive text-[11px] font-bold text-destructive-foreground animate-pulse">
                    {item.badge}
                  </span>
                )}
              </NavLink>
            )
          })}

          <div className="pt-6 px-2 mb-2 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
            Public Demo Link
          </div>
          <NavLink
            to="/s/st-tok-a9f83e1c-4b2a-4f51-b8ef-88a213e89c10"
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center justify-between rounded-lg px-3.5 py-2.5 text-sm font-medium text-muted-foreground hover:bg-muted hover:text-foreground transition-colors min-h-[44px]"
          >
            <div className="flex items-center gap-3">
              <ExternalLink className="h-4 w-4 shrink-0 text-primary" />
              <span>Finder Page Preview</span>
            </div>
            <span className="text-[10px] bg-secondary px-1.5 py-0.5 rounded text-muted-foreground">Mobile</span>
          </NavLink>
        </div>

        {/* Footer User Profile & Theme */}
        <div className="border-t border-border p-4 bg-muted/20 space-y-3">
          <div className="flex items-center justify-between px-1">
            <span className="text-xs text-muted-foreground font-medium">Appearance</span>
            <ThemeToggle variant="pill" />
          </div>

          <div className="flex items-center justify-between pt-2 border-t border-border/50">
            <div className="flex items-center gap-3 min-w-0">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary/20 text-primary font-bold text-xs">
                {initials}
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-semibold text-foreground">{displayName}</p>
                <p className="truncate text-[10px] text-muted-foreground">{email}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={onLogout}
              className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg p-2 text-muted-foreground hover:bg-muted hover:text-destructive transition-colors cursor-pointer"
              title="Sign Out"
              aria-label="Sign Out"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>
      </aside>
    </>
  )
}
