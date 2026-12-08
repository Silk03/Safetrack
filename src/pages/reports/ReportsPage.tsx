import { useState, useEffect, useRef } from 'react'
import {
  MapPin,
  Clock,
  ArrowUpRight,
  Filter,
  CheckCircle2,
  PhoneCall,
  Search,
  Navigation,
  AlertTriangle,
  RotateCcw,
  Trash2,
} from 'lucide-react'
import { Button } from '../../components/ui/Button'
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '../../components/ui/Card'
import { Badge } from '../../components/ui/Badge'
import { LocationMap } from '../../components/map/LocationMap'
import { Modal } from '../../components/ui/Modal'
import { EmptyState } from '../../components/ui/EmptyState'
import { useAuth } from '../../hooks/useAuth'
import {
  subscribeToLocationReports,
  updateReportStatusInFirestore,
  clearAllLocationReports,
  restoreSampleLocationReports,
  getInitialStarterReports,
} from '../../services/reports/reportService'
import {
  subscribeToElderlyList,
  getLocalElderlyRecords,
} from '../../services/elderly/elderlyService'
import { playAlertChime, showBrowserReportNotification } from '../../utils/audioAlert'
import {
  getActiveMapReports,
  isReportForDeactivatedPatient,
  isReportVisibleOnMap,
} from '../../utils/reportVisibility'
import type { ElderlyProfile, LocationReport, ReportStatus } from '../../types'

export function ReportsPage() {
  const { user, isDemoMode } = useAuth()
  const [elderlyList, setElderlyList] = useState<ElderlyProfile[]>(() =>
    isDemoMode ? getLocalElderlyRecords() : [],
  )
  const [reports, setReports] = useState<LocationReport[]>(() =>
    isDemoMode ? getInitialStarterReports() : [],
  )
  const [isMapSyncing, setIsMapSyncing] = useState(true)
  const [selectedMapReportId, setSelectedMapReportId] = useState<string | null>(null)
  const [mapFocusKey, setMapFocusKey] = useState(0)
  const [modalReport, setModalReport] = useState<LocationReport | null>(null)
  const [isClearModalOpen, setIsClearModalOpen] = useState(false)
  const [isClearingReports, setIsClearingReports] = useState(false)
  const [filterStatus, setFilterStatus] = useState<string>('all')
  const [searchQuery, setSearchQuery] = useState('')
  const [statusNotification, setStatusNotification] = useState<{
    type: 'success' | 'alert' | 'error'
    message: string
  } | null>(null)
  const [updatingReportIds, setUpdatingReportIds] = useState<Set<string>>(() => new Set())

  const isInitialMount = useRef(true)
  const previousReportIds = useRef<Set<string>>(new Set())
  const elderlyListRef = useRef<ElderlyProfile[]>(elderlyList)
  const mapSectionRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    elderlyListRef.current = elderlyList
  }, [elderlyList])

  // Subscribe to elderly profiles so deactivated/archived seniors are hidden from the map immediately
  useEffect(() => {
    const unsubscribe = subscribeToElderlyList(
      (profiles) => {
        setElderlyList(profiles)
      },
      (error) => {
        if (isDemoMode) {
          setElderlyList(getLocalElderlyRecords())
        } else {
          setStatusNotification({
            type: 'error',
            message: error.message || 'Unable to sync elderly profiles.',
          })
        }
      },
      user?.uid,
      isDemoMode,
    )
    return () => unsubscribe()
  }, [user?.uid, isDemoMode])

  // Subscribe to real-time Firestore reports
  useEffect(() => {
    isInitialMount.current = true
    const unsubscribe = subscribeToLocationReports(
      (liveReports) => {
        // Check for newly incoming active reports after initial mount
        if (!isInitialMount.current) {
          const latestPending = liveReports.find(
            (r) =>
              !previousReportIds.current.has(r.id) &&
              r.status === 'pending' &&
              !isReportForDeactivatedPatient(r, elderlyListRef.current),
          )
          if (latestPending) {
            playAlertChime()
            showBrowserReportNotification(latestPending.elderlyName, latestPending.finderMessage)
            setStatusNotification({
              type: 'alert',
              message: `New Found Location Report received for ${latestPending.elderlyName || 'Senior'}!`,
            })
          }
        }

        setReports(liveReports)
        previousReportIds.current = new Set(liveReports.map((r) => r.id))
        isInitialMount.current = false
      },
      (error) => {
        setStatusNotification({
          type: 'error',
          message: error.message || 'Unable to sync live location reports from cloud database.',
        })
      },
      () => {
        setIsMapSyncing(false)
      },
      user?.uid,
      isDemoMode,
    )

    return () => unsubscribe()
  }, [user?.uid, isDemoMode])

  // Auto-dismiss notification after 4 seconds
  useEffect(() => {
    if (!statusNotification) return
    const timer = setTimeout(() => {
      setStatusNotification(null)
    }, 4500)
    return () => clearTimeout(timer)
  }, [statusNotification])

  // Filter reports by status and search keyword
  const filteredReports = reports.filter((r) => {
    const matchesFilter = filterStatus === 'all' ? true : r.status === filterStatus
    const matchesSearch =
      r.elderlyName.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (r.finderMessage && r.finderMessage.toLowerCase().includes(searchQuery.toLowerCase())) ||
      r.id.toLowerCase().includes(searchQuery.toLowerCase())
    return matchesFilter && matchesSearch
  })

  const activeMapReports = getActiveMapReports(filteredReports, elderlyList)
  const effectiveSelectedMapReportId =
    selectedMapReportId && activeMapReports.some((r) => r.id === selectedMapReportId)
      ? selectedMapReportId
      : null

  // Handle status transition (pending -> contacted -> resolved)
  const handleUpdateStatus = async (reportId: string, nextStatus: ReportStatus) => {
    setUpdatingReportIds((prev) => new Set(prev).add(reportId))
    const targetReport =
      reports.find((r) => r.id === reportId) ||
      (modalReport?.id === reportId ? modalReport : undefined)
    const now = new Date().toISOString()

    // Immediate optimistic UI update
    setReports((prev) =>
      prev.map((r) =>
        r.id === reportId
          ? {
              ...r,
              status: nextStatus,
              updatedAt: now,
              resolvedAt: nextStatus === 'resolved' ? r.resolvedAt || now : undefined,
            }
          : r,
      ),
    )

    if (modalReport && modalReport.id === reportId) {
      setModalReport((prev) =>
        prev
          ? {
              ...prev,
              status: nextStatus,
              updatedAt: now,
              resolvedAt: nextStatus === 'resolved' ? prev.resolvedAt || now : undefined,
            }
          : null,
      )
    }

    try {
      await updateReportStatusInFirestore(reportId, nextStatus, targetReport)
      setStatusNotification({
        type: 'success',
        message: `Incident #${reportId.slice(0, 8)} status marked as ${nextStatus.toUpperCase()}.`,
      })
    } catch (err) {
      setStatusNotification({
        type: 'error',
        message:
          err instanceof Error ? err.message : 'Failed to save incident status update to cloud.',
      })
    } finally {
      setUpdatingReportIds((prev) => {
        const next = new Set(prev)
        next.delete(reportId)
        return next
      })
    }
  }

  // Scroll to and select report on map
  const handleFocusReportOnMap = (report: LocationReport) => {
    setSelectedMapReportId(report.id)
    setMapFocusKey((k) => k + 1)
    mapSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' })
  }

  const handleClearAllReports = async () => {
    setIsClearingReports(true)
    try {
      await clearAllLocationReports()
      setReports([])
      setModalReport(null)
      setSelectedMapReportId(null)
      setIsClearModalOpen(false)
      setStatusNotification({
        type: 'success',
        message: 'Cleared all location reports for a fresh start.',
      })
    } finally {
      setIsClearingReports(false)
    }
  }

  const pendingCount = reports.filter((r) => r.status === 'pending').length
  const contactedCount = reports.filter((r) => r.status === 'contacted').length
  const resolvedCount = reports.filter((r) => r.status === 'resolved').length

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-2 border-b border-border">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">
            Location Reports & Live Map
          </h1>
          <p className="text-sm text-muted-foreground">
            Review reported found locations, timestamps, finder messages, and update incident statuses in real time.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="pending" className="text-xs">
            {pendingCount} Pending
          </Badge>
          <Badge variant="contacted" className="text-xs">
            {contactedCount} Contacted
          </Badge>
          <Badge variant="resolved" className="text-xs">
            {resolvedCount} Resolved
          </Badge>
          {reports.length > 0 && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="min-h-[44px] px-3 text-xs text-destructive hover:bg-destructive/10 hover:text-destructive border-destructive/30"
              onClick={() => setIsClearModalOpen(true)}
            >
              <Trash2 className="w-3.5 h-3.5 shrink-0" />
              <span>Clear All</span>
            </Button>
          )}
        </div>
      </div>

      {/* Real-time Status Alert / Toast Notification */}
      {statusNotification && (
        <div
          role="status"
          aria-live="polite"
          className={`p-3.5 rounded-xl border flex items-center gap-2.5 text-xs font-semibold shadow-xs animate-in fade-in slide-in-from-top duration-200 ${
            statusNotification.type === 'alert'
              ? 'bg-red-50 dark:bg-red-950/60 border-red-300 dark:border-red-800 text-red-900 dark:text-red-200'
              : statusNotification.type === 'error'
              ? 'bg-amber-50 dark:bg-amber-950/60 border-amber-300 dark:border-amber-800 text-amber-900 dark:text-amber-200'
              : 'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-300 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200'
          }`}
        >
          {statusNotification.type === 'alert' ? (
            <AlertTriangle className="w-4 h-4 text-red-600 dark:text-red-400 shrink-0 animate-bounce" />
          ) : (
            <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
          )}
          <span className="flex-1">{statusNotification.message}</span>
        </div>
      )}

      {/* Search and Filters */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-3 bg-card p-3 rounded-xl border border-border shadow-2xs">
        <div className="relative w-full sm:w-80">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
          <input
            type="text"
            placeholder="Search report by name, message, ID..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-9 pr-4 py-2 text-sm bg-background border border-input rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring text-foreground"
          />
        </div>

        <div className="flex items-center gap-1.5 w-full sm:w-auto overflow-x-auto pb-1 sm:pb-0">
          <Filter className="w-4 h-4 text-muted-foreground hidden sm:block mr-1" />
          {(['all', 'pending', 'contacted', 'resolved'] as const).map((status) => {
            const count =
              status === 'all'
                ? reports.length
                : status === 'pending'
                ? pendingCount
                : status === 'contacted'
                ? contactedCount
                : resolvedCount

            return (
              <button
                key={status}
                type="button"
                onClick={() => setFilterStatus(status)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium capitalize transition-colors cursor-pointer whitespace-nowrap min-h-[36px] ${
                  filterStatus === status
                    ? 'bg-primary text-primary-foreground font-semibold shadow-xs'
                    : 'bg-secondary text-secondary-foreground hover:bg-muted'
                }`}
              >
                {status} ({count})
              </button>
            )
          })}
        </div>
      </div>

      {/* Map Overview Section */}
      <div ref={mapSectionRef}>
        <Card>
          <CardHeader className="pb-3 flex flex-row items-center justify-between">
            <div>
              <CardTitle className="text-base">Interactive Incidents Map</CardTitle>
              <CardDescription className="text-xs">
                Real-time GPS coordinates transmitted by public finders. Red pins signal urgent pending reports.
              </CardDescription>
            </div>
          </CardHeader>
          <CardContent>
            <LocationMap
              reports={activeMapReports}
              selectedReportId={effectiveSelectedMapReportId ?? undefined}
              focusKey={mapFocusKey}
              isLoading={isMapSyncing}
              onSelectReport={(r) => {
                setSelectedMapReportId(r.id)
                setModalReport(r)
              }}
              height="400px"
              emptyMessage={
                filterStatus === 'resolved'
                  ? 'Resolved incidents are cleared from the active map.'
                  : 'No active unresolved location pins match the current filter.'
              }
            />
          </CardContent>
        </Card>
      </div>

      {/* Reports Table / List */}
      <Card>
        <CardHeader className="pb-3 flex flex-row items-center justify-between">
          <div>
            <CardTitle className="text-base">Submitted Location History</CardTitle>
            <CardDescription className="text-xs">
              Chronological log of reported GPS pins, timestamps, and finder notes.
            </CardDescription>
          </div>
          <span className="text-xs text-muted-foreground font-medium">
            Showing {filteredReports.length} of {reports.length} reports
          </span>
        </CardHeader>
        <CardContent>
          {filteredReports.length === 0 ? (
            reports.length === 0 ? (
              <EmptyState
                icon={<MapPin className="w-6 h-6" />}
                title="No location reports yet"
                description="Incoming QR scan location reports from finders will appear here and on the live map."
                actionLabel={isDemoMode ? 'Load Sample Reports' : undefined}
                onAction={isDemoMode ? restoreSampleLocationReports : undefined}
              />
            ) : (
              <EmptyState
                icon={<MapPin className="w-6 h-6" />}
                title="No reports match your filters"
                description="Try adjusting your status filter or search keyword to view location records."
              />
            )
          ) : (
            <div className="divide-y divide-border">
              {filteredReports.map((report) => {
                const isDeactivatedPatient = isReportForDeactivatedPatient(report, elderlyList)
                const isMapVisible = isReportVisibleOnMap(report, elderlyList)

                return (
                <div
                  key={report.id}
                  className={`py-4 px-3.5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 transition-colors rounded-xl ${
                    effectiveSelectedMapReportId === report.id
                      ? 'bg-primary/5 ring-1 ring-primary/20'
                      : 'hover:bg-muted/30'
                  }`}
                >
                  <div className="flex-1 min-w-0 space-y-1.5">
                    <div className="flex items-center gap-2.5 flex-wrap">
                      <span className="font-bold text-sm text-foreground">{report.elderlyName}</span>
                      <Badge variant={report.status} />
                      {isDeactivatedPatient && <Badge variant="deactivated" />}
                      <span className="text-[11px] font-mono text-muted-foreground">
                        ID: {report.id.slice(0, 10)}
                      </span>
                    </div>

                    <p className="text-xs text-muted-foreground italic leading-relaxed">
                      {report.finderMessage
                        ? `"${report.finderMessage}"`
                        : 'No written message included by finder.'}
                    </p>

                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground pt-0.5">
                      <span className="flex items-center gap-1 font-mono">
                        <MapPin className="w-3.5 h-3.5 text-primary shrink-0" />
                        {report.latitude.toFixed(5)}, {report.longitude.toFixed(5)}
                      </span>
                      {report.accuracy && (
                        <span className="text-[11px] text-muted-foreground/80">
                          (&plusmn;{Math.round(report.accuracy)}m)
                        </span>
                      )}
                      <span className="flex items-center gap-1">
                        <Clock className="w-3.5 h-3.5 shrink-0" />
                        {new Date(report.createdAt).toLocaleString(undefined, {
                          dateStyle: 'medium',
                          timeStyle: 'short',
                        })}
                      </span>
                      {report.resolvedAt && (
                        <span className="text-[11px] text-emerald-600 dark:text-emerald-400 font-medium">
                          Resolved at {new Date(report.resolvedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Actions */}
                  <div className="flex flex-col items-stretch lg:items-end gap-2 shrink-0">
                    <div className="grid grid-cols-2 sm:flex sm:items-center sm:justify-end gap-2">
                      {isMapVisible && (
                        <Button
                          size="sm"
                          variant="outline"
                          className="min-h-[44px] px-3 text-xs whitespace-nowrap"
                          onClick={() => handleFocusReportOnMap(report)}
                        >
                          <MapPin className="w-3.5 h-3.5 text-primary shrink-0" />
                          <span>View on Map</span>
                        </Button>
                      )}

                      <Button
                        size="sm"
                        variant="secondary"
                        className="min-h-[44px] px-3.5 text-xs whitespace-nowrap"
                        onClick={() => setModalReport(report)}
                      >
                        Details
                      </Button>

                      <a
                        href={`https://www.google.com/maps?q=${report.latitude},${report.longitude}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-3 rounded-lg border border-border bg-background text-xs font-medium text-primary hover:bg-accent transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      >
                        <span>Google Maps</span>
                        <ArrowUpRight className="w-3.5 h-3.5 shrink-0" />
                      </a>

                      <a
                        href={`https://waze.com/ul?ll=${report.latitude},${report.longitude}&navigate=yes`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-3 rounded-lg border border-border bg-background text-xs font-medium text-sky-600 dark:text-sky-400 hover:bg-accent transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      >
                        <span>Waze</span>
                        <Navigation className="w-3.5 h-3.5 shrink-0" />
                      </a>
                    </div>

                    {/* Quick status actions */}
                    {report.status !== 'resolved' && (
                      <div className="flex flex-wrap items-center sm:justify-end gap-2">
                        {report.status === 'pending' && (
                          <Button
                            size="sm"
                            variant="secondary"
                            className="flex-1 sm:flex-initial min-h-[44px] px-3.5 text-xs whitespace-nowrap"
                            disabled={updatingReportIds.has(report.id)}
                            onClick={() => handleUpdateStatus(report.id, 'contacted')}
                          >
                            <PhoneCall className="w-3.5 h-3.5 shrink-0" />
                            <span>Mark Contacted</span>
                          </Button>
                        )}

                        <Button
                          size="sm"
                          variant="primary"
                          className="flex-1 sm:flex-initial min-h-[44px] px-4 text-xs whitespace-nowrap"
                          disabled={updatingReportIds.has(report.id)}
                          onClick={() => handleUpdateStatus(report.id, 'resolved')}
                        >
                          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                          <span>Resolve</span>
                        </Button>
                      </div>
                    )}
                  </div>
                </div>
                )
              })}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Clear All Reports Confirmation Modal */}
      <Modal
        isOpen={isClearModalOpen}
        onClose={() => setIsClearModalOpen(false)}
        title="Clear All Location Reports?"
        description="This will remove all location reports from your local history and dev sync storage so you can start fresh."
        maxWidth="md"
      >
        <div className="space-y-4">
          <p className="text-xs text-muted-foreground leading-relaxed">
            New QR scans from finders will continue to appear automatically on the live map. You can
            also restore starter sample reports anytime from the empty state.
          </p>
          <div className="flex items-center justify-end gap-2 pt-2 border-t border-border">
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => setIsClearModalOpen(false)}
              className="min-h-[44px] px-4 text-xs"
            >
              Cancel
            </Button>
            <Button
              type="button"
              size="sm"
              variant="destructive"
              onClick={handleClearAllReports}
              isLoading={isClearingReports}
              className="min-h-[44px] px-4 text-xs"
            >
              <Trash2 className="w-3.5 h-3.5 shrink-0" />
              <span>Yes, Clear All Reports</span>
            </Button>
          </div>
        </div>
      </Modal>

      {/* Modal Detail */}
      {modalReport && (
        <Modal
          isOpen={Boolean(modalReport)}
          onClose={() => setModalReport(null)}
          title={`Location Report Details - ${modalReport.elderlyName}`}
          description={`Report ID: ${modalReport.id} • Received on ${new Date(
            modalReport.createdAt,
          ).toLocaleString()}`}
          maxWidth="lg"
        >
          <div className="space-y-4">
            <div className="flex items-center justify-between p-3 rounded-lg bg-muted/40 border border-border">
              <span className="text-xs font-semibold text-muted-foreground">Current Incident Status</span>
              <Badge variant={modalReport.status} />
            </div>

            <div>
              <span className="text-xs font-semibold text-muted-foreground block mb-1">
                Message from Public Finder:
              </span>
              <div className="p-3.5 rounded-lg border border-border bg-card text-xs text-foreground italic leading-relaxed">
                {modalReport.finderMessage || 'No written message provided by the finder.'}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="p-3 rounded-lg border border-border bg-card">
                <span className="text-muted-foreground block font-medium mb-1">Latitude / Longitude</span>
                <span className="font-mono font-semibold text-foreground text-sm">
                  {modalReport.latitude.toFixed(6)}, {modalReport.longitude.toFixed(6)}
                </span>
              </div>
              <div className="p-3 rounded-lg border border-border bg-card">
                <span className="text-muted-foreground block font-medium mb-1">GPS Precision</span>
                <span className="font-semibold text-foreground text-sm">
                  Within &plusmn;{Math.round(modalReport.accuracy || 10)} meters
                </span>
              </div>
            </div>

            {modalReport.resolvedAt && (
              <div className="p-3 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-xs text-emerald-800 dark:text-emerald-300 flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                <span>Resolved at {new Date(modalReport.resolvedAt).toLocaleString()}</span>
              </div>
            )}

            <div className="pt-3 border-t border-border flex flex-col sm:flex-row items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <a
                  href={`https://www.google.com/maps?q=${modalReport.latitude},${modalReport.longitude}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-xs text-primary font-medium hover:underline"
                >
                  <span>Google Maps</span>
                  <ArrowUpRight className="w-3.5 h-3.5" />
                </a>
                <span className="text-muted-foreground">&bull;</span>
                <a
                  href={`https://waze.com/ul?ll=${modalReport.latitude},${modalReport.longitude}&navigate=yes`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-xs text-sky-600 dark:text-sky-400 font-medium hover:underline"
                >
                  <span>Waze</span>
                  <Navigation className="w-3.5 h-3.5" />
                </a>
              </div>

              <div className="flex items-center gap-2 w-full sm:w-auto justify-end">
                {modalReport.status === 'pending' && (
                  <Button
                    size="sm"
                    variant="secondary"
                    disabled={updatingReportIds.has(modalReport.id)}
                    onClick={() => handleUpdateStatus(modalReport.id, 'contacted')}
                  >
                    <PhoneCall className="w-3.5 h-3.5 mr-1" />
                    Mark Contacted
                  </Button>
                )}
                {modalReport.status !== 'resolved' && (
                  <Button
                    size="sm"
                    variant="primary"
                    disabled={updatingReportIds.has(modalReport.id)}
                    onClick={() => handleUpdateStatus(modalReport.id, 'resolved')}
                  >
                    <CheckCircle2 className="w-3.5 h-3.5 mr-1" />
                    Mark Resolved
                  </Button>
                )}
                {modalReport.status === 'resolved' && (
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={updatingReportIds.has(modalReport.id)}
                    onClick={() => handleUpdateStatus(modalReport.id, 'pending')}
                  >
                    <RotateCcw className="w-3.5 h-3.5 mr-1" />
                    Reopen Incident
                  </Button>
                )}
              </div>
            </div>
          </div>
        </Modal>
      )}
    </div>
  )
}
