import { useState, useEffect, useMemo } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import {
  QrCode,
  Search,
  CheckCircle,
  AlertCircle,
  ShieldCheck,
  ShieldAlert,
  Smartphone,
  Wifi,
} from 'lucide-react'
import { Input } from '../../components/ui/Input'
import { EmptyState } from '../../components/ui/EmptyState'
import { QrCard } from '../../components/qr/QrCard'
import { QrPrintModal } from '../../components/qr/QrPrintModal'
import { QrRevokeModal } from '../../components/qr/QrRevokeModal'
import { useAuth } from '../../hooks/useAuth'
import {
  subscribeToElderlyList,
  getLocalElderlyRecords,
  updateQrStatusInFirestore,
  replaceQrTokenInFirestore,
} from '../../services/elderly/elderlyService'
import {
  generateSecureQrToken,
  getDevHostIp,
  getDevHttpsPort,
  setDevHostIp,
} from '../../services/qr/qrService'
import type { ElderlyProfile } from '../../types'

type StatusFilter = 'all' | 'active' | 'deactivated'

export function QrManagementPage() {
  const navigate = useNavigate()
  const { user, isDemoMode } = useAuth()
  const [searchParams] = useSearchParams()
  const urlSearch = searchParams.get('search') ?? ''
  const [prevUrlSearch, setPrevUrlSearch] = useState(urlSearch)
  const [profiles, setProfiles] = useState<ElderlyProfile[]>(() =>
    isDemoMode ? getLocalElderlyRecords() : [],
  )
  const [isLoading, setIsLoading] = useState(!isDemoMode)
  const [searchQuery, setSearchQuery] = useState(urlSearch)
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all')

  // Modals state
  const [selectedForPrint, setSelectedForPrint] = useState<ElderlyProfile | null>(null)
  const [selectedForRevoke, setSelectedForRevoke] = useState<ElderlyProfile | null>(null)
  const [feedbackMsg, setFeedbackMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null)
  const [hostIp, setHostIp] = useState<string>(getDevHostIp)
  const devHttpsPort = getDevHttpsPort()
  const qrDisplayPort =
    devHttpsPort || (typeof window !== 'undefined' && window.location.port ? window.location.port : '5173')
  const isHttpsQrActive =
    Boolean(devHttpsPort) || (typeof window !== 'undefined' && window.location.protocol === 'https:')
  const isLocalDevHost =
    import.meta.env.DEV ||
    (typeof window !== 'undefined' &&
      (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1'))
  const hostedOrigin =
    (import.meta.env.VITE_PUBLIC_APP_URL as string | undefined)?.replace(/\/$/, '') ||
    (typeof window !== 'undefined' ? window.location.origin : 'https://safe-track-taupe.vercel.app')
  const [isEditingIp, setIsEditingIp] = useState(false)
  const [ipDraft, setIpDraft] = useState<string>(getDevHostIp)

  // Sync search query when URL ?search= changes without cascading effect
  if (urlSearch !== prevUrlSearch) {
    setPrevUrlSearch(urlSearch)
    if (urlSearch) {
      setSearchQuery(urlSearch)
    }
  }

  // Subscribe to live senior profiles
  useEffect(() => {
    const unsubscribe = subscribeToElderlyList(
      (liveProfiles) => {
        setProfiles(liveProfiles)
        setIsLoading(false)
      },
      (error) => {
        console.warn('Elderly subscription error:', error)
        if (isDemoMode) {
          setProfiles(getLocalElderlyRecords())
        } else {
          setFeedbackMsg({
            type: 'error',
            text: error.message || 'Unable to load QR bracelet records from cloud database.',
          })
        }
        setIsLoading(false)
      },
      user?.uid,
      isDemoMode,
    )
    return () => unsubscribe()
  }, [user?.uid, isDemoMode])

  // Auto-dismiss notification toast cleanly
  useEffect(() => {
    if (!feedbackMsg) return
    const timer = setTimeout(() => setFeedbackMsg(null), 4500)
    return () => clearTimeout(timer)
  }, [feedbackMsg])

  // Helper notification dispatcher
  const notify = (text: string, type: 'success' | 'error' = 'success') => {
    setFeedbackMsg({ type, text })
  }

  const handleSaveHostIp = () => {
    const cleaned = ipDraft.trim()
    if (!cleaned) {
      notify('Please enter a valid LAN IPv4 address or hostname, or click Auto.', 'error')
      return
    }
    setDevHostIp(cleaned)
    const updated = getDevHostIp()
    setHostIp(updated)
    setIpDraft(updated)
    setIsEditingIp(false)
    notify(`QR scan host IP updated to ${updated}.`)
  }

  const handleResetHostIp = () => {
    setDevHostIp('')
    const updated = getDevHostIp()
    setHostIp(updated)
    setIpDraft(updated)
    setIsEditingIp(false)
    notify(`QR scan host IP reset to auto-detected (${updated}).`)
  }

  // Toggle QR Status (Active / Deactivated)
  const handleToggleStatus = async (profile: ElderlyProfile) => {
    const nextStatus = profile.qrStatus === 'active' ? 'deactivated' : 'active'
    try {
      await updateQrStatusInFirestore(profile.id, profile.qrToken, nextStatus)
      notify(`QR Code for ${profile.fullName} is now ${nextStatus.toUpperCase()}.`)
    } catch {
      notify('Failed to update QR status. Please check connection.', 'error')
    }
  }

  // Revoke & Replace QR Token
  const handleConfirmRevoke = async (profile: ElderlyProfile) => {
    const newToken = generateSecureQrToken()
    try {
      await replaceQrTokenInFirestore(profile.id, profile.qrToken, newToken, profile)
      notify(`Replaced QR token for ${profile.fullName}. Previous bracelet was revoked.`)
    } catch {
      notify('Failed to revoke and replace QR token.', 'error')
    }
  }

  // Filtered and searched list
  const filteredProfiles = useMemo(() => {
    return profiles.filter((p) => {
      const matchesSearch =
        p.fullName.toLowerCase().includes(searchQuery.toLowerCase()) ||
        p.emergencyContactPhone.includes(searchQuery) ||
        p.qrToken.toLowerCase().includes(searchQuery.toLowerCase())

      if (!matchesSearch) return false
      if (statusFilter === 'active') return p.qrStatus === 'active'
      if (statusFilter === 'deactivated') return p.qrStatus === 'deactivated'
      return true
    })
  }, [profiles, searchQuery, statusFilter])

  const activeCount = profiles.filter((p) => p.qrStatus === 'active').length
  const deactivatedCount = profiles.filter((p) => p.qrStatus === 'deactivated').length

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-2 border-b border-border">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">
            QR Bracelet Management
          </h1>
          <p className="text-sm text-muted-foreground">
            Generate, print, download, or revoke emergency QR identification codes for elderly bracelets.
          </p>
        </div>

        {/* Quick Stats Pill */}
        <div className="flex items-center gap-2">
          <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-500/10 border border-emerald-500/20 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>{activeCount} Active</span>
          </div>
          {deactivatedCount > 0 && (
            <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-500/10 border border-amber-500/20 text-xs font-semibold text-amber-700 dark:text-amber-400">
              <ShieldAlert className="w-3.5 h-3.5" />
              <span>{deactivatedCount} Deactivated</span>
            </div>
          )}
        </div>
      </div>

      {/* QR Scan Endpoint Banner (Hosted HTTPS vs Local Dev Wi-Fi) */}
      {isLocalDevHost ? (
        <div className="p-3.5 rounded-xl bg-primary/10 border border-primary/20 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-primary">
          <div className="flex items-start sm:items-center gap-2">
            <Smartphone className="w-4 h-4 shrink-0 mt-0.5 sm:mt-0" />
            <span>
              <strong>Phone Camera Scanning Enabled:</strong> QR codes encode your{' '}
              {isHttpsQrActive ? 'HTTPS' : 'local'} Wi-Fi link (
              <span className="font-mono font-bold">
                {isHttpsQrActive ? 'https' : 'http'}://{hostIp}:{qrDisplayPort}
              </span>
              ) so smartphones on your Wi-Fi automatically prompt for real GPS upon scanning.
              {!isHttpsQrActive && (
                <span className="block mt-0.5 text-[11px] opacity-90">
                  For exact phone GPS over Wi-Fi, run <code className="font-mono font-semibold">npm run dev:https</code> so the QR link uses HTTPS.
                </span>
              )}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {isEditingIp ? (
              <div className="flex items-center gap-1.5">
                <input
                  type="text"
                  value={ipDraft}
                  onChange={(e) => setIpDraft(e.target.value)}
                  placeholder="192.168.x.x"
                  aria-label="Local Wi-Fi IP address"
                  className="w-32 px-2.5 py-1.5 rounded-lg border border-border bg-card text-foreground font-mono text-xs min-h-[44px]"
                />
                <button
                  type="button"
                  onClick={handleSaveHostIp}
                  className="px-3 py-1.5 rounded-lg bg-primary text-primary-foreground font-semibold text-[11px] min-h-[44px] cursor-pointer"
                >
                  Save
                </button>
                <button
                  type="button"
                  onClick={handleResetHostIp}
                  className="px-3 py-1.5 rounded-lg border border-border bg-card text-foreground font-semibold text-[11px] min-h-[44px] cursor-pointer"
                >
                  Auto
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setIpDraft(hostIp)
                  setIsEditingIp(true)
                }}
                className="px-3 py-1.5 rounded-lg border border-primary/30 bg-card/80 text-primary hover:bg-card font-semibold text-[11px] min-h-[44px] cursor-pointer"
              >
                Change IP
              </button>
            )}
            <div className="inline-flex items-center gap-1 text-[11px] font-semibold text-muted-foreground">
              <Wifi className="w-3.5 h-3.5 text-emerald-600" />
              <span>LAN Wi-Fi</span>
            </div>
          </div>
        </div>
      ) : (
        <div className="p-3.5 rounded-xl bg-primary/10 border border-primary/20 flex items-center justify-between gap-3 text-xs text-primary">
          <div className="flex items-start sm:items-center gap-2">
            <Smartphone className="w-4 h-4 shrink-0 mt-0.5 sm:mt-0" />
            <span>
              <strong>Hosted HTTPS QR Active:</strong> Bracelets link directly to{' '}
              <span className="font-mono font-bold">{hostedOrigin}</span> so any smartphone camera
              on cellular or Wi-Fi can open the finder page and share real GPS coordinates.
            </span>
          </div>
          <div className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 shrink-0">
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>HTTPS Ready</span>
          </div>
        </div>
      )}

      {/* Notification Toast Banner */}
      {feedbackMsg && (
        <div
          className={`p-3.5 rounded-xl border flex items-center gap-2 text-xs font-semibold transition-all ${
            feedbackMsg.type === 'success'
              ? 'bg-blue-50 dark:bg-blue-950/40 border-blue-200 dark:border-blue-900 text-blue-800 dark:text-blue-300'
              : 'bg-red-50 dark:bg-red-950/40 border-red-200 dark:border-red-900 text-red-800 dark:text-red-300'
          }`}
        >
          {feedbackMsg.type === 'success' ? (
            <CheckCircle className="w-4 h-4 text-blue-600 shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
          )}
          <span>{feedbackMsg.text}</span>
        </div>
      )}

      {/* Search and Status Filters */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
        {/* Search */}
        <div className="relative flex-1 max-w-md">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
          <Input
            placeholder="Search by senior name, phone, or token..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="pl-9 text-xs h-10"
          />
        </div>

        {/* Filter Pills */}
        <div className="flex items-center rounded-xl bg-muted p-1 gap-1 text-xs font-semibold self-start sm:self-auto">
          <button
            type="button"
            onClick={() => setStatusFilter('all')}
            className={`px-3 py-1.5 rounded-lg transition-all cursor-pointer ${
              statusFilter === 'all'
                ? 'bg-card text-foreground shadow-xs'
                : 'text-muted-foreground hover:text-foreground'
            }`}
          >
            All ({profiles.length})
          </button>
          <button
            type="button"
            onClick={() => setStatusFilter('active')}
            className={`px-3 py-1.5 rounded-lg transition-all cursor-pointer ${
              statusFilter === 'active'
                ? 'bg-card text-emerald-700 dark:text-emerald-400 shadow-xs'
                : 'text-muted-foreground hover:text-foreground'
            }`}
          >
            Active ({activeCount})
          </button>
          <button
            type="button"
            onClick={() => setStatusFilter('deactivated')}
            className={`px-3 py-1.5 rounded-lg transition-all cursor-pointer ${
              statusFilter === 'deactivated'
                ? 'bg-card text-slate-800 dark:text-slate-300 shadow-xs'
                : 'text-muted-foreground hover:text-foreground'
            }`}
          >
            Deactivated ({deactivatedCount})
          </button>
        </div>
      </div>

      {/* QR Cards Grid */}
      {isLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {[1, 2].map((i) => (
            <div key={i} className="h-72 rounded-xl border border-border bg-card p-6 animate-pulse space-y-4">
              <div className="h-5 bg-muted rounded w-1/3" />
              <div className="h-40 bg-muted/50 rounded-xl" />
              <div className="h-8 bg-muted rounded" />
            </div>
          ))}
        </div>
      ) : profiles.length === 0 ? (
        <EmptyState
          icon={<QrCode className="w-6 h-6" />}
          title="No QR Bracelets Generated Yet"
          description="Register your first senior in the Elderly Registry to automatically generate an emergency QR code."
          actionLabel="Go to Elderly Registry"
          onAction={() => navigate('/elderly')}
        />
      ) : filteredProfiles.length === 0 ? (
        <EmptyState
          icon={<Search className="w-6 h-6" />}
          title="No Bracelets Match Search"
          description={`No senior bracelets match "${searchQuery}". Try adjusting search keywords or clearing status filter.`}
          actionLabel="Clear Filters"
          onAction={() => {
            setSearchQuery('')
            setStatusFilter('all')
          }}
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-2 gap-6">
          {filteredProfiles.map((profile) => (
            <QrCard
              key={profile.id}
              profile={profile}
              onPrint={(p) => setSelectedForPrint(p)}
              onRevoke={(p) => setSelectedForRevoke(p)}
              onToggleStatus={handleToggleStatus}
              onNotify={(msg) => notify(msg)}
            />
          ))}
        </div>
      )}

      {/* Printable ID Card Modal */}
      <QrPrintModal
        isOpen={Boolean(selectedForPrint)}
        onClose={() => setSelectedForPrint(null)}
        profile={selectedForPrint}
      />

      {/* Revoke & Replace Confirmation Modal */}
      <QrRevokeModal
        isOpen={Boolean(selectedForRevoke)}
        onClose={() => setSelectedForRevoke(null)}
        profile={selectedForRevoke}
        onConfirmRevoke={handleConfirmRevoke}
      />
    </div>
  )
}
