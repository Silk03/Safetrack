import { useState, useEffect, useMemo } from 'react'
import { useSearchParams } from 'react-router-dom'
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
import {
  subscribeToElderlyList,
  getLocalElderlyRecords,
  updateQrStatusInFirestore,
  replaceQrTokenInFirestore,
} from '../../services/elderly/elderlyService'
import {
  generateSecureQrToken,
  getDevHostIp,
} from '../../services/qr/qrService'
import type { ElderlyProfile } from '../../types'

type StatusFilter = 'all' | 'active' | 'deactivated'

export function QrManagementPage() {
  const [searchParams] = useSearchParams()
  const initialSearch = searchParams.get('search') || ''
  const [profiles, setProfiles] = useState<ElderlyProfile[]>(getLocalElderlyRecords)
  const [isLoading, setIsLoading] = useState(false)
  const [searchQuery, setSearchQuery] = useState(initialSearch)
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all')

  // Modals state
  const [selectedForPrint, setSelectedForPrint] = useState<ElderlyProfile | null>(null)
  const [selectedForRevoke, setSelectedForRevoke] = useState<ElderlyProfile | null>(null)
  const [feedbackMsg, setFeedbackMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null)

  // Update search query if URL param changes
  useEffect(() => {
    const param = searchParams.get('search')
    if (param !== null) {
      setSearchQuery(param)
    }
  }, [searchParams])

  // Subscribe to live senior profiles
  useEffect(() => {
    const unsubscribe = subscribeToElderlyList(
      (liveProfiles) => {
        if (liveProfiles && liveProfiles.length > 0) {
          setProfiles(liveProfiles)
        } else {
          setProfiles(getLocalElderlyRecords())
        }
        setIsLoading(false)
      },
      (error) => {
        console.warn('Firestore subscription notice (using fallback local data):', error)
        setProfiles(getLocalElderlyRecords())
        setIsLoading(false)
      },
    )
    return () => unsubscribe()
  }, [])

  // Helper notification dispatcher
  const notify = (text: string, type: 'success' | 'error' = 'success') => {
    setFeedbackMsg({ type, text })
    setTimeout(() => setFeedbackMsg(null), 4500)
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

      {/* Local Wi-Fi Mobile Scanning Notice */}
      <div className="p-3.5 rounded-xl bg-primary/10 border border-primary/20 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-primary">
        <div className="flex items-center gap-2">
          <Smartphone className="w-4 h-4 shrink-0" />
          <span>
            <strong>Phone Camera Scanning Enabled:</strong> QR codes encode your local Wi-Fi IP (
            <span className="font-mono font-bold">{getDevHostIp()}:5173</span>) with offline emergency data fallback so smartphones on your Wi-Fi can scan and open the finder page immediately.
          </span>
        </div>
        <div className="inline-flex items-center gap-1 text-[11px] font-semibold text-muted-foreground">
          <Wifi className="w-3.5 h-3.5 text-emerald-600" />
          <span>LAN Wi-Fi</span>
        </div>
      </div>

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
          onAction={() => (window.location.href = '/elderly')}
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
