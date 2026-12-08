import { useState, useEffect, useRef } from 'react'
import { Link } from 'react-router-dom'
import {
  Users,
  QrCode,
  MapPin,
  AlertCircle,
  PlusCircle,
  ArrowUpRight,
  Clock,
  ShieldAlert,
  Navigation,
  RotateCcw,
  Bell,
} from 'lucide-react'
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '../../components/ui/Card'
import { Button } from '../../components/ui/Button'
import { Badge } from '../../components/ui/Badge'
import { LocationMap } from '../../components/map/LocationMap'
import { Modal } from '../../components/ui/Modal'
import { useAuth } from '../../hooks/useAuth'
import {
  subscribeToElderlyList,
  getLocalElderlyRecords,
} from '../../services/elderly/elderlyService'
import {
  subscribeToLocationReports,
  updateReportStatusInFirestore,
  getInitialStarterReports,
} from '../../services/reports/reportService'
import {
  getActiveMapReports,
  getActivePendingReports,
  isReportForDeactivatedPatient,
} from '../../utils/reportVisibility'
import { playAlertChime, showBrowserReportNotification } from '../../utils/audioAlert'
import type { ElderlyProfile, LocationReport } from '../../types'

export function DashboardPage() {
  const { user, isDemoMode } = useAuth()
  const [elderlyList, setElderlyList] = useState<ElderlyProfile[]>(() =>
    isDemoMode ? getLocalElderlyRecords() : [],
  )
  const [reports, setReports] = useState<LocationReport[]>(() =>
    isDemoMode ? getInitialStarterReports() : [],
  )
  const [selectedReport, setSelectedReport] = useState<LocationReport | null>(null)
  const [isLiveReports, setIsLiveReports] = useState(!isDemoMode)
  const [isMapSyncing, setIsMapSyncing] = useState(true)
  const [syncError, setSyncError] = useState<string | null>(null)
  const [notifPermission, setNotifPermission] = useState<NotificationPermission | 'unsupported'>(
    () => (typeof Notification !== 'undefined' ? Notification.permission : 'unsupported'),
  )
  const isInitialReportsMount = useRef(true)
  const prevPendingIds = useRef<Set<string>>(new Set())
  const elderlyListRef = useRef<ElderlyProfile[]>(elderlyList)

  useEffect(() => {
    elderlyListRef.current = elderlyList
  }, [elderlyList])

  // Subscribe to elderly profiles
  useEffect(() => {
    const unsubscribe = subscribeToElderlyList(
      (profiles) => {
        setElderlyList(profiles)
      },
      (error) => {
        if (isDemoMode) {
          setElderlyList(getLocalElderlyRecords())
        } else {
          setSyncError(error.message || 'Unable to sync elderly profiles.')
        }
      },
      user?.uid,
      isDemoMode,
    )
    return () => unsubscribe()
  }, [user?.uid, isDemoMode])

  // Subscribe to real-time location reports
  useEffect(() => {
    isInitialReportsMount.current = true
    const unsubscribe = subscribeToLocationReports(
      (liveReports) => {
        if (!isInitialReportsMount.current) {
          const newestPending = liveReports.find(
            (r) =>
              !prevPendingIds.current.has(r.id) &&
              r.status === 'pending' &&
              !isReportForDeactivatedPatient(r, elderlyListRef.current),
          )
          if (newestPending) {
            playAlertChime()
            showBrowserReportNotification(newestPending.elderlyName, newestPending.finderMessage)
          }
        }
        prevPendingIds.current = new Set(liveReports.map((r) => r.id))
        isInitialReportsMount.current = false
        setReports(liveReports)
        setIsLiveReports(!isDemoMode || liveReports.length > 0)
        setSyncError(null)
      },
      (error) => {
        setSyncError(error.message || 'Unable to sync live location reports.')
      },
      () => {
        setIsMapSyncing(false)
      },
      user?.uid,
      isDemoMode,
    )
    return () => unsubscribe()
  }, [user?.uid, isDemoMode])

  const handleEnableBrowserAlerts = async () => {
    if (typeof Notification === 'undefined') return
    try {
      const result = await Notification.requestPermission()
      setNotifPermission(result)
    } catch {
      // Ignore permission prompt errors
    }
  }

  const activeQrCount = elderlyList.filter((e) => e.qrStatus === 'active').length
  const activePercentage =
    elderlyList.length > 0 ? Math.round((activeQrCount / elderlyList.length) * 100) : 0
  const pendingReports = getActivePendingReports(reports, elderlyList)
  const activeMapReports = getActiveMapReports(reports, elderlyList)

  const handleUpdateStatus = async (
    reportId: string,
    newStatus: 'pending' | 'contacted' | 'resolved',
  ) => {
    const targetReport =
      reports.find((r) => r.id === reportId) ||
      (selectedReport?.id === reportId ? selectedReport : undefined)
    const now = new Date().toISOString()

    // Optimistic UI update
    setReports((prev) =>
      prev.map((r) =>
        r.id === reportId
          ? {
              ...r,
              status: newStatus,
              updatedAt: now,
              resolvedAt: newStatus === 'resolved' ? r.resolvedAt || now : undefined,
            }
          : r,
      ),
    )

    if (selectedReport && selectedReport.id === reportId) {
      setSelectedReport((prev) =>
        prev
          ? {
              ...prev,
              status: newStatus,
              updatedAt: now,
              resolvedAt: newStatus === 'resolved' ? prev.resolvedAt || now : undefined,
            }
          : null,
      )
    }

    try {
      await updateReportStatusInFirestore(reportId, newStatus, targetReport)
    } catch (err) {
      setSyncError(
        err instanceof Error ? err.message : 'Failed to update report status in cloud database.',
      )
    }
  }

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      {/* Top Banner: Greeting & Quick Status */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 pb-2 border-b border-border">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">Caregiver Dashboard</h1>
          <p className="text-sm text-muted-foreground">
            Monitor registered seniors, manage emergency QR bracelets, and review incoming location reports.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {!isDemoMode && notifPermission === 'default' && (
            <Button
              type="button"
              variant="outline"
              size="md"
              onClick={handleEnableBrowserAlerts}
              className="min-h-[44px]"
            >
              <Bell className="w-4 h-4 text-primary" />
              Enable Alerts
            </Button>
          )}
          <Link to="/elderly">
            <Button variant="primary" size="md">
              <PlusCircle className="w-4 h-4" />
              Register Elderly
            </Button>
          </Link>
          <Link to="/reports">
            <Button variant="outline" size="md">
              <MapPin className="w-4 h-4 text-primary" />
              Live Map
            </Button>
          </Link>
        </div>
      </div>

      {/* Sync Error Banner */}
      {syncError && (
        <div
          role="alert"
          className="rounded-xl border border-red-300 dark:border-red-900 bg-red-50 dark:bg-red-950/40 p-3.5 text-xs font-medium text-red-800 dark:text-red-200 flex items-center gap-2"
        >
          <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
          <span>{syncError}</span>
        </div>
      )}

      {/* Urgent Attention Alert Banner */}
      {pendingReports.length > 0 && (
        <div className="rounded-xl border border-red-300 dark:border-red-900 bg-red-50/90 dark:bg-red-950/40 p-4 shadow-xs">
          <div className="flex items-start gap-3">
            <div className="p-2 rounded-lg bg-red-100 dark:bg-red-900/60 text-red-700 dark:text-red-300 mt-0.5">
              <ShieldAlert className="w-5 h-5 animate-pulse" />
            </div>
            <div className="flex-1">
              <h3 className="text-sm font-bold text-red-900 dark:text-red-200">
                Action Required: {pendingReports.length} Elderly Found Report Pending
              </h3>
              <p className="text-xs text-red-800 dark:text-red-300 mt-1 leading-relaxed">
                A member of the public reported locating{' '}
                <strong>{pendingReports.map((r) => r.elderlyName).join(', ')}</strong>. Please review their location
                and contact the finder or responders immediately.
              </p>
              <div className="mt-3 flex items-center gap-2">
                <Button
                  size="sm"
                  variant="destructive"
                  onClick={() => setSelectedReport(pendingReports[0])}
                >
                  View Urgent Report
                </Button>
                <Link to="/reports">
                  <Button size="sm" variant="outline" className="bg-card">
                    See All Reports
                  </Button>
                </Link>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Overview Metric Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Total Registered Elderly */}
        <Card className="hover:shadow-md transition-shadow">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardDescription className="text-xs font-semibold uppercase tracking-wider">
              Registered Seniors
            </CardDescription>
            <div className="p-2 rounded-lg bg-primary/10 text-primary">
              <Users className="w-4 h-4" />
            </div>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-foreground">{elderlyList.length}</div>
            <p className="text-xs text-muted-foreground mt-1 flex items-center gap-1">
              <span className="text-emerald-600 dark:text-emerald-400 font-medium font-mono">
                {activePercentage}%
              </span>{' '}
              profiles active
            </p>
          </CardContent>
        </Card>

        {/* Active QR Bracelets */}
        <Card className="hover:shadow-md transition-shadow">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardDescription className="text-xs font-semibold uppercase tracking-wider">
              Active QR Bracelets
            </CardDescription>
            <div className="p-2 rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
              <QrCode className="w-4 h-4" />
            </div>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-foreground">{activeQrCount}</div>
            <p className="text-xs text-muted-foreground mt-1">
              {elderlyList.length - activeQrCount} deactivated or pending
            </p>
          </CardContent>
        </Card>

        {/* Total Location Reports */}
        <Card className="hover:shadow-md transition-shadow">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardDescription className="text-xs font-semibold uppercase tracking-wider">
              Total Reports
            </CardDescription>
            <div className="p-2 rounded-lg bg-blue-500/10 text-blue-600 dark:text-blue-400">
              <MapPin className="w-4 h-4" />
            </div>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-foreground">{reports.length}</div>
            <p className="text-xs text-muted-foreground mt-1">Found location submissions</p>
          </CardContent>
        </Card>

        {/* Pending Alerts */}
        <Card
          className={`hover:shadow-md transition-shadow ${
            pendingReports.length > 0 ? 'border-red-300 dark:border-red-900 bg-red-50/20' : ''
          }`}
        >
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardDescription className="text-xs font-semibold uppercase tracking-wider">
              Pending Alerts
            </CardDescription>
            <div className="p-2 rounded-lg bg-destructive/10 text-destructive">
              <AlertCircle className="w-4 h-4" />
            </div>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-destructive">{pendingReports.length}</div>
            <p className="text-xs text-muted-foreground mt-1">
              {pendingReports.length === 0 ? 'No unresolved alerts' : 'Requires immediate response'}
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Main Grid: Interactive Map + Recent Reports Feed */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left Column: Interactive Map Overview (7 cols) */}
        <div className="lg:col-span-7 space-y-4">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between pb-3">
              <div>
                <CardTitle className="text-base">Found Locations Map</CardTitle>
                <CardDescription className="text-xs">
                  Real-time pins from finder location reports across Bulacan & nearby areas.
                </CardDescription>
              </div>
              <Link
                to="/reports"
                className="text-xs font-medium text-primary hover:underline flex items-center gap-1"
              >
                Expand View <ArrowUpRight className="w-3.5 h-3.5" />
              </Link>
            </CardHeader>
            <CardContent>
              <LocationMap
                reports={activeMapReports}
                selectedReportId={selectedReport?.id}
                isLoading={isMapSyncing}
                onSelectReport={(r) => setSelectedReport(r)}
                height="360px"
                emptyMessage="No active unresolved location pins on the map."
              />
            </CardContent>
          </Card>
        </div>

        {/* Right Column: Recent Reports Feed (5 cols) */}
        <div className="lg:col-span-5 space-y-4">
          <Card className="h-full flex flex-col">
            <CardHeader className="flex flex-row items-center justify-between pb-3">
              <div>
                <CardTitle className="text-base">Recent Location Reports</CardTitle>
                <CardDescription className="text-xs">Latest submissions from public finders</CardDescription>
              </div>
              <span className="flex items-center gap-1.5 text-[11px] font-semibold text-muted-foreground">
                <span className={`h-2 w-2 rounded-full ${isLiveReports ? 'bg-emerald-500 animate-pulse' : 'bg-muted-foreground/60'}`} />
                {isLiveReports ? 'Live Feed' : 'Demo Feed'}
              </span>
            </CardHeader>
            <CardContent className="flex-1 space-y-3 overflow-y-auto max-h-[400px]">
              {reports.map((report) => (
                <div
                  key={report.id}
                  role="button"
                  tabIndex={0}
                  onClick={() => setSelectedReport(report)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault()
                      setSelectedReport(report)
                    }
                  }}
                  className={`p-3.5 rounded-xl border transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                    selectedReport?.id === report.id
                      ? 'border-primary bg-primary/5 shadow-xs'
                      : 'border-border bg-card hover:bg-muted/40'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2 mb-1.5">
                    <span className="font-semibold text-sm text-foreground">{report.elderlyName}</span>
                    <Badge variant={report.status} />
                  </div>
                  <p className="text-xs text-muted-foreground line-clamp-2 mb-2 italic">
                    {report.finderMessage ? `"${report.finderMessage}"` : 'No message included'}
                  </p>
                  <div className="flex items-center justify-between text-[11px] text-muted-foreground pt-1 border-t border-border/50">
                    <span className="flex items-center gap-1">
                      <Clock className="w-3 h-3" />
                      {new Date(report.createdAt).toLocaleTimeString([], {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </span>
                    <span className="font-mono text-[10px]">
                      {report.latitude.toFixed(4)}, {report.longitude.toFixed(4)}
                    </span>
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Report Detail Modal */}
      {selectedReport && (
        <Modal
          isOpen={Boolean(selectedReport)}
          onClose={() => setSelectedReport(null)}
          title={`Location Report: ${selectedReport.elderlyName}`}
          description={`Report ID: ${selectedReport.id} • Submitted at ${new Date(
            selectedReport.createdAt,
          ).toLocaleString()}`}
          maxWidth="lg"
        >
          <div className="space-y-4">
            <div className="flex items-center justify-between p-3 rounded-lg bg-muted/40 border border-border">
              <span className="text-xs font-medium text-muted-foreground">Current Status:</span>
              <Badge variant={selectedReport.status} />
            </div>

            <div>
              <label className="text-xs font-semibold text-muted-foreground block mb-1">
                Finder&apos;s Message:
              </label>
              <div className="p-3 rounded-lg border border-border bg-card text-sm text-foreground italic">
                {selectedReport.finderMessage || 'No message provided by the finder.'}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="p-2.5 rounded-lg border border-border bg-card">
                <span className="text-muted-foreground block">GPS Coordinates</span>
                <span className="font-mono font-semibold text-foreground">
                  {selectedReport.latitude.toFixed(5)}, {selectedReport.longitude.toFixed(5)}
                </span>
              </div>
              <div className="p-2.5 rounded-lg border border-border bg-card">
                <span className="text-muted-foreground block">GPS Accuracy</span>
                <span className="font-semibold text-foreground">
                  ~{Math.round(selectedReport.accuracy || 10)} meters
                </span>
              </div>
            </div>

            {/* Quick Status Action Buttons */}
            <div className="pt-2 border-t border-border flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-3">
                <a
                  href={`https://www.google.com/maps?q=${selectedReport.latitude},${selectedReport.longitude}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-xs text-primary font-medium hover:underline"
                >
                  Google Maps <ArrowUpRight className="w-3.5 h-3.5" />
                </a>
                <span className="text-muted-foreground">&bull;</span>
                <a
                  href={`https://waze.com/ul?ll=${selectedReport.latitude},${selectedReport.longitude}&navigate=yes`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-xs text-sky-600 dark:text-sky-400 font-medium hover:underline"
                >
                  Waze <Navigation className="w-3.5 h-3.5" />
                </a>
              </div>

              <div className="flex items-center gap-2">
                {selectedReport.status === 'pending' && (
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => handleUpdateStatus(selectedReport.id, 'contacted')}
                  >
                    Mark as Contacted
                  </Button>
                )}
                {selectedReport.status !== 'resolved' && (
                  <Button
                    size="sm"
                    variant="primary"
                    onClick={() => handleUpdateStatus(selectedReport.id, 'resolved')}
                  >
                    Mark as Resolved
                  </Button>
                )}
                {selectedReport.status === 'resolved' && (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => handleUpdateStatus(selectedReport.id, 'pending')}
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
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
