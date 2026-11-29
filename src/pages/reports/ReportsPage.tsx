import { useState } from 'react'
import {
  MapPin,
  Clock,
  ArrowUpRight,
  Filter,
  CheckCircle2,
  PhoneCall,
  Search,
} from 'lucide-react'
import { Button } from '../../components/ui/Button'
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '../../components/ui/Card'
import { Badge } from '../../components/ui/Badge'
import { LocationMap } from '../../components/map/LocationMap'
import { Modal } from '../../components/ui/Modal'
import { EmptyState } from '../../components/ui/EmptyState'
import { MOCK_LOCATION_REPORTS } from '../../utils/mockData'
import type { LocationReport, ReportStatus } from '../../types'

export function ReportsPage() {
  const [reports, setReports] = useState<LocationReport[]>(MOCK_LOCATION_REPORTS)
  const [selectedReport, setSelectedReport] = useState<LocationReport | null>(null)
  const [filterStatus, setFilterStatus] = useState<string>('all')
  const [searchQuery, setSearchQuery] = useState('')
  const [statusNotification, setStatusNotification] = useState('')

  // Filter reports
  const filteredReports = reports.filter((r) => {
    const matchesFilter = filterStatus === 'all' ? true : r.status === filterStatus
    const matchesSearch =
      r.elderlyName.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (r.finderMessage && r.finderMessage.toLowerCase().includes(searchQuery.toLowerCase()))
    return matchesFilter && matchesSearch
  })

  // Update status handler
  const handleUpdateStatus = (reportId: string, nextStatus: ReportStatus) => {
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
    if (selectedReport && selectedReport.id === reportId) {
      setSelectedReport((prev) => (prev ? { ...prev, status: nextStatus } : null))
    }
    setStatusNotification(`Report ${reportId} marked as ${nextStatus.toUpperCase()}.`)
    setTimeout(() => setStatusNotification(''), 3500)
  }

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-2 border-b border-border">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">Location Reports & Live Map</h1>
          <p className="text-sm text-muted-foreground">
            Review reported found locations, timestamps, finder messages, and update incident statuses.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Badge variant="pending" className="text-xs">
            {reports.filter((r) => r.status === 'pending').length} Pending
          </Badge>
          <Badge variant="contacted" className="text-xs">
            {reports.filter((r) => r.status === 'contacted').length} Contacted
          </Badge>
          <Badge variant="resolved" className="text-xs">
            {reports.filter((r) => r.status === 'resolved').length} Resolved
          </Badge>
        </div>
      </div>

      {/* Notification Toast */}
      {statusNotification && (
        <div className="p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 flex items-center gap-2 text-xs font-semibold text-emerald-800 dark:text-emerald-300">
          <CheckCircle2 className="w-4 h-4 text-emerald-600" />
          {statusNotification}
        </div>
      )}

      {/* Search and Filters */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-3 bg-card p-3 rounded-xl border border-border shadow-2xs">
        <div className="relative w-full sm:w-80">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
          <input
            type="text"
            placeholder="Search report by name or message..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-9 pr-4 py-2 text-sm bg-background border border-input rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          />
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto">
          <Filter className="w-4 h-4 text-muted-foreground hidden sm:block" />
          {(['all', 'pending', 'contacted', 'resolved'] as const).map((status) => (
            <button
              key={status}
              onClick={() => setFilterStatus(status)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium capitalize transition-colors cursor-pointer ${
                filterStatus === status
                  ? 'bg-primary text-primary-foreground font-semibold'
                  : 'bg-secondary text-secondary-foreground hover:bg-muted'
              }`}
            >
              {status} ({status === 'all' ? reports.length : reports.filter((r) => r.status === status).length})
            </button>
          ))}
        </div>
      </div>

      {/* Map Overview Section */}
      <Card>
        <CardHeader className="pb-3 flex flex-row items-center justify-between">
          <div>
            <CardTitle className="text-base">Interactive Incidents Map</CardTitle>
            <CardDescription className="text-xs">
              Pins show GPS locations submitted by finders. Red indicates urgent pending reports.
            </CardDescription>
          </div>
        </CardHeader>
        <CardContent>
          <LocationMap
            reports={filteredReports}
            selectedReportId={selectedReport?.id}
            onSelectReport={(r) => setSelectedReport(r)}
            height="380px"
          />
        </CardContent>
      </Card>

      {/* Reports Table / List */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">Submitted Location History</CardTitle>
          <CardDescription className="text-xs">
            Chronological log of reported GPS coordinates and finder notes.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {filteredReports.length === 0 ? (
            <EmptyState
              icon={<MapPin className="w-6 h-6" />}
              title="No reports match your filters"
              description="No location submissions found for the selected criteria."
            />
          ) : (
            <div className="divide-y divide-border">
              {filteredReports.map((report) => (
                <div
                  key={report.id}
                  className={`py-4 flex flex-col md:flex-row md:items-center justify-between gap-4 transition-colors p-3 rounded-lg ${
                    selectedReport?.id === report.id ? 'bg-primary/5' : 'hover:bg-muted/30'
                  }`}
                >
                  <div className="space-y-1 max-w-xl">
                    <div className="flex items-center gap-2.5">
                      <span className="font-bold text-sm text-foreground">{report.elderlyName}</span>
                      <Badge variant={report.status} />
                      <span className="text-[11px] font-mono text-muted-foreground">ID: {report.id}</span>
                    </div>

                    <p className="text-xs text-muted-foreground italic">
                      {report.finderMessage ? `"${report.finderMessage}"` : 'No message included by finder.'}
                    </p>

                    <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground pt-1">
                      <span className="flex items-center gap-1 font-mono">
                        <MapPin className="w-3.5 h-3.5 text-primary" />
                        {report.latitude.toFixed(5)}, {report.longitude.toFixed(5)}
                      </span>
                      <span className="flex items-center gap-1">
                        <Clock className="w-3.5 h-3.5" />
                        {new Date(report.createdAt).toLocaleString()}
                      </span>
                    </div>
                  </div>

                  {/* Actions */}
                  <div className="flex items-center gap-2">
                    <Button
                      size="sm"
                      variant="outline"
                      className="text-xs"
                      onClick={() => setSelectedReport(report)}
                    >
                      View on Map
                    </Button>

                    <a
                      href={`https://www.google.com/maps?q=${report.latitude},${report.longitude}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex"
                    >
                      <Button size="sm" variant="ghost" className="text-xs text-primary">
                        Google Maps <ArrowUpRight className="w-3.5 h-3.5 ml-1" />
                      </Button>
                    </a>

                    {/* Quick status actions */}
                    {report.status === 'pending' && (
                      <Button
                        size="sm"
                        variant="secondary"
                        className="text-xs"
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
                        className="text-xs"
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
      {selectedReport && (
        <Modal
          isOpen={Boolean(selectedReport)}
          onClose={() => setSelectedReport(null)}
          title={`Location Report Details - ${selectedReport.elderlyName}`}
          description={`Timestamp: ${new Date(selectedReport.createdAt).toLocaleString()}`}
          maxWidth="lg"
        >
          <div className="space-y-4">
            <div className="flex items-center justify-between p-3 rounded-lg bg-muted/40 border border-border">
              <span className="text-xs font-semibold text-muted-foreground">Current Status</span>
              <Badge variant={selectedReport.status} />
            </div>

            <div>
              <span className="text-xs font-semibold text-muted-foreground block mb-1">
                Message from Finder:
              </span>
              <div className="p-3 rounded-lg border border-border bg-card text-xs text-foreground italic leading-relaxed">
                {selectedReport.finderMessage || 'No written message provided.'}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="p-3 rounded-lg border border-border bg-card">
                <span className="text-muted-foreground block font-medium">Latitude / Longitude</span>
                <span className="font-mono font-semibold text-foreground">
                  {selectedReport.latitude.toFixed(6)}, {selectedReport.longitude.toFixed(6)}
                </span>
              </div>
              <div className="p-3 rounded-lg border border-border bg-card">
                <span className="text-muted-foreground block font-medium">GPS Precision</span>
                <span className="font-semibold text-foreground">
                  Within ~{selectedReport.accuracy || 10} meters
                </span>
              </div>
            </div>

            <div className="pt-2 border-t border-border flex items-center justify-between">
              <a
                href={`https://www.google.com/maps?q=${selectedReport.latitude},${selectedReport.longitude}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 text-xs text-primary font-medium hover:underline"
              >
                Open in External Maps <ArrowUpRight className="w-3.5 h-3.5" />
              </a>

              <div className="flex items-center gap-2">
                {selectedReport.status === 'pending' && (
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => handleUpdateStatus(selectedReport.id, 'contacted')}
                  >
                    Mark Contacted
                  </Button>
                )}
                {selectedReport.status !== 'resolved' && (
                  <Button
                    size="sm"
                    variant="primary"
                    onClick={() => handleUpdateStatus(selectedReport.id, 'resolved')}
                  >
                    Mark Resolved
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
