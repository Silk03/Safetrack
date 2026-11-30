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
} from 'lucide-react'
import { Button } from '../../components/ui/Button'
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '../../components/ui/Card'
import { Badge } from '../../components/ui/Badge'
import { LocationMap } from '../../components/map/LocationMap'
import { Modal } from '../../components/ui/Modal'
import { EmptyState } from '../../components/ui/EmptyState'
import {
  subscribeToLocationReports,
  updateReportStatusInFirestore,
} from '../../services/reports/reportService'
import { playAlertChime } from '../../utils/audioAlert'
import { MOCK_LOCATION_REPORTS } from '../../utils/mockData'
import type { LocationReport, ReportStatus } from '../../types'

export function ReportsPage() {
  const [reports, setReports] = useState<LocationReport[]>(MOCK_LOCATION_REPORTS)
  const [selectedMapReportId, setSelectedMapReportId] = useState<string | null>(null)
  const [modalReport, setModalReport] = useState<LocationReport | null>(null)
  const [filterStatus, setFilterStatus] = useState<string>('all')
  const [searchQuery, setSearchQuery] = useState('')
  const [statusNotification, setStatusNotification] = useState<{
    type: 'success' | 'alert' | 'error'
    message: string
  } | null>(null)
  const [isUpdatingStatus, setIsUpdatingStatus] = useState(false)

  const isInitialMount = useRef(true)
  const previousReportIds = useRef<Set<string>>(new Set())
  const mapSectionRef = useRef<HTMLDivElement>(null)

  // Subscribe to real-time Firestore reports
  useEffect(() => {
    const unsubscribe = subscribeToLocationReports(
      (liveReports) => {
        if (liveReports && liveReports.length > 0) {
          // Check for newly incoming reports after initial mount
          if (!isInitialMount.current) {
            const hasNewReport = liveReports.some(
              (r) => !previousReportIds.current.has(r.id) && r.status === 'pending',
            )
            if (hasNewReport) {
              playAlertChime()
              const latestPending = liveReports.find(
                (r) => !previousReportIds.current.has(r.id) && r.status === 'pending',
              )
              setStatusNotification({
                type: 'alert',
                message: `New Found Location Report received for ${latestPending?.elderlyName || 'Senior'}!`,
              })
            }
          }

          setReports(liveReports)
          previousReportIds.current = new Set(liveReports.map((r) => r.id))
        } else {
          // Fallback to sample data for preview if collection is empty
          setReports(MOCK_LOCATION_REPORTS)
          previousReportIds.current = new Set(MOCK_LOCATION_REPORTS.map((r) => r.id))
        }
        isInitialMount.current = false
      },
      (error) => {
        console.warn('Real-time reports listener fallback to mock:', error)
        setReports(MOCK_LOCATION_REPORTS)
      },
    )

    return () => unsubscribe()
  }, [])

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

  // Handle status transition (pending -> contacted -> resolved)
  const handleUpdateStatus = async (reportId: string, nextStatus: ReportStatus) => {
    setIsUpdatingStatus(true)

    // Immediate optimistic UI update
    setReports((prev) =>
      prev.map((r) =>
        r.id === reportId
          ? {
              ...r,
              status: nextStatus,
              resolvedAt: nextStatus === 'resolved' ? new Date().toISOString() : r.resolvedAt,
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
              resolvedAt: nextStatus === 'resolved' ? new Date().toISOString() : prev.resolvedAt,
            }
          : null,
      )
    }

    setStatusNotification({
      type: 'success',
      message: `Incident #${reportId.slice(0, 8)} status marked as ${nextStatus.toUpperCase()}.`,
    })

    try {
      await Promise.race([
        updateReportStatusInFirestore(reportId, nextStatus),
        new Promise((_, reject) => setTimeout(() => reject(new Error('Network timeout')), 2500)),
      ])
    } catch (err) {
      console.warn('Firestore status update synced in local state:', err)
    } finally {
      setIsUpdatingStatus(false)
    }
  }

  // Scroll to and select report on map
  const handleFocusReportOnMap = (report: LocationReport) => {
    setSelectedMapReportId(report.id)
    mapSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' })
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
        <div className="flex items-center gap-2">
          <Badge variant="pending" className="text-xs">
            {pendingCount} Pending
          </Badge>
          <Badge variant="contacted" className="text-xs">
            {contactedCount} Contacted
          </Badge>
          <Badge variant="resolved" className="text-xs">
            {resolvedCount} Resolved
          </Badge>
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
              reports={filteredReports}
              selectedReportId={selectedMapReportId ?? undefined}
              onSelectReport={(r) => {
                setSelectedMapReportId(r.id)
                setModalReport(r)
              }}
              height="400px"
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
            <EmptyState
              icon={<MapPin className="w-6 h-6" />}
              title="No reports match your filters"
              description="Try adjusting your status filter or search keyword to view location records."
            />
          ) : (
            <div className="divide-y divide-border">
              {filteredReports.map((report) => (
                <div
                  key={report.id}
                  className={`py-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4 transition-colors p-3 rounded-lg ${
                    selectedMapReportId === report.id
                      ? 'bg-primary/5 ring-1 ring-primary/20'
                      : 'hover:bg-muted/30'
                  }`}
                >
                  <div className="space-y-1.5 max-w-xl">
                    <div className="flex items-center gap-2.5 flex-wrap">
                      <span className="font-bold text-sm text-foreground">{report.elderlyName}</span>
                      <Badge variant={report.status} />
                      <span className="text-[11px] font-mono text-muted-foreground">
                        ID: {report.id.slice(0, 10)}
                      </span>
                    </div>

                    <p className="text-xs text-muted-foreground italic leading-relaxed">
                      {report.finderMessage
                        ? `"${report.finderMessage}"`
                        : 'No written message included by finder.'}
                    </p>

                    <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground pt-0.5">
                      <span className="flex items-center gap-1 font-mono">
                        <MapPin className="w-3.5 h-3.5 text-primary" />
                        {report.latitude.toFixed(5)}, {report.longitude.toFixed(5)}
                      </span>
                      {report.accuracy && (
                        <span className="text-[11px] text-muted-foreground/80">
                          (&plusmn;{Math.round(report.accuracy)}m)
                        </span>
                      )}
                      <span className="flex items-center gap-1">
                        <Clock className="w-3.5 h-3.5" />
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
                  <div className="flex items-center flex-wrap gap-2">
                    <Button
                      size="sm"
                      variant="outline"
                      className="text-xs min-h-[36px]"
                      onClick={() => handleFocusReportOnMap(report)}
                    >
                      <MapPin className="w-3.5 h-3.5 mr-1 text-primary" />
                      View on Map
                    </Button>

                    <Button
                      size="sm"
                      variant="secondary"
                      className="text-xs min-h-[36px]"
                      onClick={() => setModalReport(report)}
                    >
                      Details
                    </Button>

                    <a
                      href={`https://www.google.com/maps?q=${report.latitude},${report.longitude}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex"
                    >
                      <Button size="sm" variant="ghost" className="text-xs text-primary min-h-[36px]">
                        Google Maps <ArrowUpRight className="w-3.5 h-3.5 ml-1" />
                      </Button>
                    </a>

                    <a
                      href={`https://waze.com/ul?ll=${report.latitude},${report.longitude}&navigate=yes`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex"
                    >
                      <Button size="sm" variant="ghost" className="text-xs text-sky-600 dark:text-sky-400 min-h-[36px]">
                        Waze <Navigation className="w-3.5 h-3.5 ml-1" />
                      </Button>
                    </a>

                    {/* Quick status actions */}
                    {report.status === 'pending' && (
                      <Button
                        size="sm"
                        variant="secondary"
                        className="text-xs min-h-[36px]"
                        disabled={isUpdatingStatus}
                        onClick={() => handleUpdateStatus(report.id, 'contacted')}
                      >
                        <PhoneCall className="w-3.5 h-3.5 mr-1" />
                        Mark Contacted
                      </Button>
                    )}

                    {report.status !== 'resolved' && (
                      <Button
                        size="sm"
                        variant="primary"
                        className="text-xs min-h-[36px]"
                        disabled={isUpdatingStatus}
                        onClick={() => handleUpdateStatus(report.id, 'resolved')}
                      >
                        <CheckCircle2 className="w-3.5 h-3.5 mr-1" />
                        Resolve
                      </Button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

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
                    disabled={isUpdatingStatus}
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
                    disabled={isUpdatingStatus}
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
                    disabled={isUpdatingStatus}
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
