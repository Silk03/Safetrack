import { Outlet } from 'react-router-dom'
import { Shield } from 'lucide-react'
import { ThemeToggle } from '../components/ui/ThemeToggle'

export function PublicLayout() {
  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col justify-between antialiased transition-colors">
      {/* Lightweight Public Header */}
      <header className="w-full bg-card border-b border-border py-3 px-4 shadow-2xs">
        <div className="max-w-md mx-auto flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-primary text-primary-foreground flex items-center justify-center shadow-xs">
              <Shield className="w-4 h-4" />
            </div>
            <div>
              <span className="font-bold text-sm text-foreground tracking-tight">SafeTrack</span>
              <span className="block text-[10px] text-muted-foreground font-medium">Assistance & Identification</span>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-[11px] font-semibold text-primary bg-primary/10 px-2 py-0.5 rounded-full hidden sm:inline-block">
              Emergency Help
            </span>
            <ThemeToggle />
          </div>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="flex-1 w-full max-w-md mx-auto p-4 flex flex-col justify-center">
        <Outlet />
      </main>

      {/* Minimal Footer */}
      <footer className="w-full py-4 text-center text-xs text-muted-foreground border-t border-border/50">
        <p>SafeTrack Elderly Safety System &bull; Confidential & Secure</p>
      </footer>
    </div>
  )
}
