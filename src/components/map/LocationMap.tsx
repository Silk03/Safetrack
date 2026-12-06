import { useEffect, useRef, useCallback, useState } from 'react'
import L from 'leaflet'
import { Focus, Navigation, MapPinOff } from 'lucide-react'
import {
  OSM_TILE_OPTIONS,
  OSM_TILE_URL,
  SHARED_LEAFLET_MAP_OPTIONS,
  observeMapResize,
} from './leafletConfig'
import type { LocationReport, ReportStatus } from '../../types'

interface LocationMapProps {
  reports: LocationReport[]
  selectedReportId?: string
  focusKey?: number
  isLoading?: boolean
  onSelectReport?: (report: LocationReport) => void
  center?: [number, number]
  zoom?: number
  height?: string
  emptyMessage?: string
}

interface MarkerEntry {
  marker: L.Marker
  signature: string
  report: LocationReport
}

const REPORT_STATUS_META: Record<
  ReportStatus,
  {
    label: string
    pinModifier: string
    badgeModifier: string
    zIndexOffset: number
  }
> = {
  pending: {
    label: 'PENDING ALERT',
    pinModifier: 'safetrack-map-pin-head--pending',
    badgeModifier: 'safetrack-popup-badge--pending',
    zIndexOffset: 250,
  },
  contacted: {
    label: 'CONTACTED',
    pinModifier: 'safetrack-map-pin-head--contacted',
    badgeModifier: 'safetrack-popup-badge--contacted',
    zIndexOffset: 0,
  },
  resolved: {
    label: 'RESOLVED',
    pinModifier: 'safetrack-map-pin-head--resolved',
    badgeModifier: 'safetrack-popup-badge--resolved',
    zIndexOffset: 0,
  },
}

function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;')
}

function buildMarkerIcon(report: LocationReport, isSelected: boolean): L.DivIcon {
  const statusMeta = REPORT_STATUS_META[report.status]
  const wrapperClass = isSelected
    ? 'safetrack-map-pin-wrapper safetrack-map-pin-wrapper--selected'
    : 'safetrack-map-pin-wrapper'
  const selectedHeadClass = isSelected ? 'safetrack-map-pin-head--selected' : ''
  const pingMarkup = report.status === 'pending' ? '<div class="safetrack-map-pin-ping"></div>' : ''

  return L.divIcon({
    className: 'custom-map-pin',
    html: `
      <div class="${wrapperClass}">
        ${pingMarkup}
        <div class="safetrack-map-pin-head ${statusMeta.pinModifier} ${selectedHeadClass}">
          <div class="safetrack-map-pin-dot"></div>
        </div>
      </div>
    `,
    iconSize: [32, 32],
    iconAnchor: [16, 32],
    popupAnchor: [0, -32],
  })
}

function buildPopupHtml(report: LocationReport): string {
  const statusMeta = REPORT_STATUS_META[report.status]
  const formattedTime = escapeHtml(
    new Date(report.createdAt).toLocaleString(undefined, {
      dateStyle: 'short',
      timeStyle: 'short',
    }),
  )
  const safeName = escapeHtml(report.elderlyName)
  const safeMessage = report.finderMessage
    ? `&ldquo;${escapeHtml(report.finderMessage)}&rdquo;`
    : 'No written message from finder.'
  const accuracyText = report.accuracy ? ` (&plusmn;${Math.round(report.accuracy)}m)` : ''

  return `
    <div class="safetrack-map-popup">
      <div class="safetrack-popup-header">
        <strong class="safetrack-popup-title">${safeName}</strong>
        <span class="safetrack-popup-badge ${statusMeta.badgeModifier}">${statusMeta.label}</span>
      </div>

      <div class="safetrack-popup-meta">
        Reported: <b>${formattedTime}</b>
      </div>

      <div class="safetrack-popup-message">${safeMessage}</div>

      <div class="safetrack-popup-coords">
        GPS: ${report.latitude.toFixed(5)}, ${report.longitude.toFixed(5)}${accuracyText}
      </div>

      <div class="safetrack-popup-actions">
        <a
          href="https://www.google.com/maps?q=${report.latitude},${report.longitude}"
          target="_blank"
          rel="noopener noreferrer"
          class="safetrack-popup-link safetrack-popup-link--primary"
        >
          <span>Navigate with Google Maps</span>
        </a>
        <a
          href="https://waze.com/ul?ll=${report.latitude},${report.longitude}&navigate=yes"
          target="_blank"
          rel="noopener noreferrer"
          class="safetrack-popup-link safetrack-popup-link--secondary"
        >
          <span>Open in Waze</span>
        </a>
      </div>
    </div>
  `
}

export function LocationMap({
  reports,
  selectedReportId,
  focusKey = 0,
  isLoading = false,
  onSelectReport,
  center = [14.8358, 120.8142], // Default Bulacan region
  zoom = 13,
  height = '400px',
  emptyMessage = 'No location pins match the current filter.',
}: LocationMapProps) {
  const mapContainerRef = useRef<HTMLDivElement>(null)
  const mapInstanceRef = useRef<L.Map | null>(null)
  const markersRef = useRef<Record<string, MarkerEntry>>({})
  const reportsRef = useRef<LocationReport[]>(reports)
  const onSelectReportRef = useRef(onSelectReport)
  const hasAutoFittedRef = useRef(false)
  const knownReportIdsRef = useRef<Set<string>>(new Set())
  const prevSelectionKeyRef = useRef<string | undefined>(undefined)
  const [currentZoom, setCurrentZoom] = useState<number>(zoom)

  useEffect(() => {
    reportsRef.current = reports
  }, [reports])

  useEffect(() => {
    onSelectReportRef.current = onSelectReport
  }, [onSelectReport])

  // Initialize Map once
  useEffect(() => {
    const container = mapContainerRef.current
    if (!container || mapInstanceRef.current) return

    const map = L.map(container, {
      ...SHARED_LEAFLET_MAP_OPTIONS,
      center,
      zoom,
    })

    L.tileLayer(OSM_TILE_URL, {
      ...OSM_TILE_OPTIONS,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
    }).addTo(map)

    map.on('zoomend', () => {
      setCurrentZoom(map.getZoom())
    })

    mapInstanceRef.current = map
    const stopObservingResize = observeMapResize(container, map)

    return () => {
      stopObservingResize()
      map.remove()
      mapInstanceRef.current = null
      markersRef.current = {}
      hasAutoFittedRef.current = false
      knownReportIdsRef.current = new Set()
      prevSelectionKeyRef.current = undefined
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Fit bounds helper (explicit user action or initial non-empty mount)
  const fitAllBounds = useCallback(() => {
    const map = mapInstanceRef.current
    const currentReports = reportsRef.current
    if (!map || currentReports.length === 0) return

    const bounds = L.latLngBounds([])
    currentReports.forEach((r) => bounds.extend([r.latitude, r.longitude]))
    map.stop()
    map.fitBounds(bounds, { padding: [48, 48], maxZoom: 16, animate: true })
  }, [])

  // Incrementally sync markers without tearing down popups or resetting user zoom
  useEffect(() => {
    const map = mapInstanceRef.current
    if (!map) return

    const nextIds = new Set(reports.map((r) => r.id))
    const newlyAddedReports = reports.filter((r) => !knownReportIdsRef.current.has(r.id))
    knownReportIdsRef.current = nextIds

    for (const id of Object.keys(markersRef.current)) {
      if (!nextIds.has(id)) {
        markersRef.current[id].marker.remove()
        delete markersRef.current[id]
      }
    }

    const bounds = L.latLngBounds([])

    reports.forEach((report) => {
      const isSelected = report.id === selectedReportId
      const statusMeta = REPORT_STATUS_META[report.status]
      const signature = [
        report.latitude,
        report.longitude,
        report.status,
        report.elderlyName,
        report.finderMessage ?? '',
        report.accuracy ?? '',
        isSelected ? '1' : '0',
      ].join('|')

      const zIndexOffset = isSelected ? 500 : statusMeta.zIndexOffset
      const existing = markersRef.current[report.id]

      if (existing) {
        existing.report = report
        if (existing.signature !== signature) {
          existing.marker.setLatLng([report.latitude, report.longitude])
          existing.marker.setIcon(buildMarkerIcon(report, isSelected))
          existing.marker.setPopupContent(buildPopupHtml(report))
          existing.marker.setZIndexOffset(zIndexOffset)
          existing.marker.getElement()?.setAttribute('title', `${report.elderlyName} (${statusMeta.label})`)
          existing.signature = signature
        }
      } else {
        const marker = L.marker([report.latitude, report.longitude], {
          icon: buildMarkerIcon(report, isSelected),
          title: `${report.elderlyName} (${statusMeta.label})`,
          zIndexOffset,
        }).addTo(map)

        marker.bindPopup(buildPopupHtml(report), { maxWidth: 280 })

        marker.on('click', () => {
          const latest = markersRef.current[report.id]?.report ?? report
          onSelectReportRef.current?.(latest)
        })

        markersRef.current[report.id] = {
          marker,
          signature,
          report,
        }
      }

      bounds.extend([report.latitude, report.longitude])
    })

    // Fit bounds on initial non-empty load (once initial sync completes), or when a newly arrived
    // pin is outside the viewport, without touching user zoom/pan during routine background polling.
    if (!isLoading && reports.length > 0 && !selectedReportId) {
      if (!hasAutoFittedRef.current) {
        hasAutoFittedRef.current = true
        map.fitBounds(bounds, { padding: [48, 48], maxZoom: 15, animate: false })
      } else if (newlyAddedReports.length > 0) {
        const currentBounds = map.getBounds()
        const hasOffscreenNewPin = newlyAddedReports.some(
          (r) => !currentBounds.contains([r.latitude, r.longitude]),
        )
        if (hasOffscreenNewPin) {
          map.stop()
          map.fitBounds(bounds, { padding: [48, 48], maxZoom: 15, animate: true })
        }
      }
    }
  }, [reports, selectedReportId, isLoading])

  // Center on newly selected report without resetting on background report polls
  useEffect(() => {
    const map = mapInstanceRef.current
    if (!map) return

    if (!selectedReportId) {
      prevSelectionKeyRef.current = undefined
      return
    }

    const selectionKey = `${selectedReportId}:${focusKey}`
    if (prevSelectionKeyRef.current === selectionKey) return

    const report = reportsRef.current.find((r) => r.id === selectedReportId)
    if (!report) return

    prevSelectionKeyRef.current = selectionKey
    hasAutoFittedRef.current = true

    const targetZoom = Math.max(map.getZoom(), 16)
    map.stop()
    map.flyTo([report.latitude, report.longitude], targetZoom, { duration: 0.75 })
    markersRef.current[report.id]?.marker.openPopup()
  }, [selectedReportId, focusKey, reports])

  return (
    <div
      role="region"
      aria-label="Interactive incidents and found locations map"
      className="relative isolate z-0 w-full rounded-xl overflow-hidden border border-border shadow-xs"
    >
      <div ref={mapContainerRef} style={{ height, width: '100%' }} />

      {/* Empty filter overlay */}
      {reports.length === 0 && (
        <div className="pointer-events-none absolute inset-0 z-[500] flex items-center justify-center p-4">
          <div className="bg-card/95 backdrop-blur-xs border border-border rounded-xl px-4 py-2.5 shadow-md flex items-center gap-2 text-xs font-medium text-muted-foreground">
            <MapPinOff className="w-4 h-4 text-primary shrink-0" />
            <span>{emptyMessage}</span>
          </div>
        </div>
      )}

      {/* Floating Fit All Action Button */}
      {!isLoading && reports.length > 0 && (
        <div className="absolute top-3 right-3 z-[1000] flex items-center gap-2">
          <span
            className="hidden sm:inline-flex items-center px-2.5 min-h-[36px] bg-card/90 backdrop-blur-xs text-muted-foreground text-[11px] font-mono font-semibold rounded-lg shadow-sm border border-border"
            aria-label={`Current zoom level ${currentZoom}`}
          >
            Zoom {currentZoom}x
          </span>
          <button
            type="button"
            onClick={fitAllBounds}
            className="flex items-center gap-1.5 px-3 min-h-[44px] bg-card/95 hover:bg-muted text-foreground text-xs font-semibold rounded-lg shadow-md border border-border backdrop-blur-xs transition-colors cursor-pointer"
            title="Fit all markers in view"
            aria-label="Fit all report locations in view"
          >
            <Focus className="w-4 h-4 text-primary" />
            <span>Fit All ({reports.length})</span>
          </button>
        </div>
      )}

      {/* Map Attribution Bar */}
      <div className="absolute bottom-2 right-2 z-[1000] bg-card/90 backdrop-blur-xs px-2.5 py-1 rounded-md text-[11px] text-muted-foreground border border-border flex items-center gap-1.5 pointer-events-none">
        <Navigation className="w-3 h-3 text-primary" />
        <span>Leaflet &bull; &copy; OpenStreetMap</span>
      </div>

      <style>{`
        @keyframes leaflet-ping {
          75%, 100% {
            transform: scale(1.8);
            opacity: 0;
          }
        }
      `}</style>
    </div>
  )
}
