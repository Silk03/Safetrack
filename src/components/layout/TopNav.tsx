import { Link } from 'react-router-dom'
import { Menu, ShieldAlert, Bell, ShieldCheck } from 'lucide-react'
import { ThemeToggle } from '../ui/ThemeToggle'

interface TopNavProps {
  onOpenSidebar: () => void
  pendingReportsCount?: number
}

export function TopNav({ onOpenSidebar, pendingReportsCount = 1 }: TopNavProps) {
  return (
    <header className="sticky top-0 z-30 flex h-16 w-full items-center justify-between border-b border-border bg-card/85 px-4 md:px-8 backdrop-blur-md transition-colors">
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={onOpenSidebar}
          className="inline-flex items-center justify-center min-h-[44px] min-w-[44px] rounded-lg p-2 text-muted-foreground hover:bg-muted md:hidden cursor-pointer"
          aria-label="Open sidebar"
        >
          <Menu className="h-5 w-5" />
        </button>

        {/* System Active Badge */}
        <div className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-primary/10 border border-primary/20 text-xs font-semibold text-primary">
          <ShieldCheck className="w-3.5 h-3.5 text-primary" />
          SafeTrack Emergency Network
        </div>
      </div>

      <div className="flex items-center gap-2.5">
        {/* Urgent Alert Banner / Status */}
        {pendingReportsCount > 0 ? (
          <Link
            to="/reports"
            className="inline-flex items-center gap-2 px-3 py-1.5 min-h-[36px] rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-xs font-semibold text-red-700 dark:text-red-400 hover:bg-red-100 dark:hover:bg-red-950/60 transition-colors"
          >
            <ShieldAlert className="w-4 h-4 text-red-600 animate-bounce" />
            <span className="hidden md:inline">{pendingReportsCount} Pending Alert</span>
          </Link>
        ) : (
          <div className="inline-flex items-center gap-2 px-3 py-1.5 min-h-[36px] rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 text-xs font-medium text-emerald-700 dark:text-emerald-400">
            <span className="h-2 w-2 rounded-full bg-emerald-500" />
            <span className="hidden md:inline">All Clear</span>
          </div>
        )}

        {/* Theme Toggle (Light / Dark) */}
        <ThemeToggle />

        <Link
          to="/reports"
          className="relative inline-flex items-center justify-center min-h-[44px] min-w-[44px] rounded-lg p-2 text-muted-foreground hover:bg-muted hover:text-foreground transition-colors"
          aria-label={
            pendingReportsCount > 0
              ? `Notifications: ${pendingReportsCount} pending location alerts`
              : 'View location reports'
          }
          title="View Location Reports"
        >
          <Bell className="h-4 w-4" />
          {pendingReportsCount > 0 && (
            <span className="absolute top-2.5 right-2.5 h-2 w-2 rounded-full bg-destructive" />
          )}
        </Link>
      </div>
    </header>
  )
}
