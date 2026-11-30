import { useEffect, useRef, useCallback } from 'react'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { Focus, Navigation } from 'lucide-react'
import type { LocationReport } from '../../types'

interface LocationMapProps {
  reports: LocationReport[]
  selectedReportId?: string
  onSelectReport?: (report: LocationReport) => void
  center?: [number, number]
  zoom?: number
  height?: string
}

export function LocationMap({
  reports,
  selectedReportId,
  onSelectReport,
  center = [14.8358, 120.8142], // Default Bulacan region
  zoom = 13,
  height = '400px',
}: LocationMapProps) {
  const mapContainerRef = useRef<HTMLDivElement>(null)
  const mapInstanceRef = useRef<L.Map | null>(null)
  const markersRef = useRef<{ [key: string]: L.Marker }>({})

  // Initialize Map
  useEffect(() => {
    if (!mapContainerRef.current || mapInstanceRef.current) return

    const map = L.map(mapContainerRef.current, {
      center,
      zoom,
      zoomControl: true,
      attributionControl: true,
    })

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
    }).addTo(map)

    mapInstanceRef.current = map

    // Handle container resize cleanly
    const resizeObserver = new ResizeObserver(() => {
      map.invalidateSize()
    })
    resizeObserver.observe(mapContainerRef.current)

    return () => {
      resizeObserver.disconnect()
      map.remove()
      mapInstanceRef.current = null
    }
  }, [])

  // Fit bounds helper
  const fitAllBounds = useCallback(() => {
    const map = mapInstanceRef.current
    if (!map || reports.length === 0) return

    const bounds = L.latLngBounds([])
    reports.forEach((r) => bounds.extend([r.latitude, r.longitude]))
    map.fitBounds(bounds, { padding: [48, 48], maxZoom: 16 })
  }, [reports])

  // Sync Markers
  useEffect(() => {
    const map = mapInstanceRef.current
    if (!map) return

    // Clear old markers
    Object.values(markersRef.current).forEach((m) => m.remove())
    markersRef.current = {}

    if (reports.length === 0) return

    const bounds = L.latLngBounds([])

    reports.forEach((report) => {
      const isSelected = report.id === selectedReportId
      const isPending = report.status === 'pending'
      const isContacted = report.status === 'contacted'

      // Pin colors conforming to semantic status
      const pinBg = isPending ? '#dc2626' : isContacted ? '#d97706' : '#16a34a'
      const pinBorder = isSelected ? '#1d4ed8' : '#ffffff'
      const statusLabel = isPending ? 'PENDING ALERT' : isContacted ? 'CONTACTED' : 'RESOLVED'
      const statusBadgeBg = isPending ? '#fee2e2' : isContacted ? '#fef3c7' : '#dcfce7'
      const statusBadgeText = isPending ? '#991b1b' : isContacted ? '#92400e' : '#166534'

      const customIcon = L.divIcon({
        className: 'custom-map-pin',
        html: `
          <div style="position: relative; width: 32px; height: 32px; display: flex; align-items: center; justify-content: center;">
            ${
              isPending
                ? `<div style="
                    position: absolute;
                    width: 44px;
                    height: 44px;
                    border-radius: 50%;
                    background: rgba(220, 38, 38, 0.35);
                    animation: leaflet-ping 1.6s cubic-bezier(0, 0, 0.2, 1) infinite;
                  "></div>`
                : ''
            }
            <div style="
              background-color: ${pinBg};
              width: 30px;
              height: 30px;
              border-radius: 50% 50% 50% 0;
              transform: rotate(-45deg);
              border: 3px solid ${pinBorder};
              box-shadow: 0 4px 10px rgba(0, 0, 0, 0.3);
              display: flex;
              align-items: center;
              justify-content: center;
              cursor: pointer;
              transition: transform 0.15s ease;
            ">
              <div style="
                width: 9px;
                height: 9px;
                background-color: #ffffff;
                border-radius: 50%;
                transform: rotate(45deg);
              "></div>
            </div>
          </div>
        `,
        iconSize: [32, 32],
        iconAnchor: [16, 32],
        popupAnchor: [0, -32],
      })

      const marker = L.marker([report.latitude, report.longitude], {
        icon: customIcon,
        title: `${report.elderlyName} (${statusLabel})`,
      }).addTo(map)

      const formattedTime = new Date(report.createdAt).toLocaleString(undefined, {
        dateStyle: 'short',
        timeStyle: 'short',
      })

      const popupHtml = `
        <div style="padding: 6px 2px; font-family: Inter, system-ui, sans-serif; min-width: 220px; color: #0f172a;">
          <div style="display: flex; align-items: center; justify-content: space-between; gap: 8px; margin-bottom: 6px;">
            <strong style="font-size: 14px; font-weight: 700; color: #0f172a;">${report.elderlyName}</strong>
            <span style="
              font-size: 10px;
              font-weight: 700;
              padding: 2px 6px;
              border-radius: 4px;
              background-color: ${statusBadgeBg};
              color: ${statusBadgeText};
              text-transform: uppercase;
            ">${statusLabel}</span>
          </div>

          <div style="font-size: 11px; color: #64748b; margin-bottom: 6px;">
            Reported: <b>${formattedTime}</b>
          </div>

          <div style="
            font-size: 11px;
            color: #334155;
            background: #f8fafc;
            border: 1px solid #e2e8f0;
            border-radius: 6px;
            padding: 6px 8px;
            margin-bottom: 8px;
            font-style: italic;
            line-height: 1.4;
          ">
            ${report.finderMessage ? `"${report.finderMessage}"` : 'No written message from finder.'}
          </div>

          <div style="font-size: 10px; color: #64748b; font-family: monospace; margin-bottom: 8px;">
            GPS: ${report.latitude.toFixed(5)}, ${report.longitude.toFixed(5)}
            ${report.accuracy ? ` (±${Math.round(report.accuracy)}m)` : ''}
          </div>

          <div style="display: flex; flex-direction: column; gap: 4px; border-top: 1px solid #e2e8f0; padding-top: 6px;">
            <a
              href="https://www.google.com/maps?q=${report.latitude},${report.longitude}"
              target="_blank"
              rel="noopener noreferrer"
              style="
                display: inline-flex;
                align-items: center;
                gap: 4px;
                color: #2563eb;
                font-size: 11px;
                font-weight: 600;
                text-decoration: none;
              "
            >
              <span>🧭 Navigate with Google Maps</span>
            </a>
            <a
              href="https://waze.com/ul?ll=${report.latitude},${report.longitude}&navigate=yes"
              target="_blank"
              rel="noopener noreferrer"
              style="
                display: inline-flex;
                align-items: center;
                gap: 4px;
                color: #0284c7;
                font-size: 11px;
                font-weight: 600;
                text-decoration: none;
              "
            >
              <span>🚗 Open in Waze</span>
            </a>
          </div>
        </div>
      `

      marker.bindPopup(popupHtml, { maxWidth: 280 })

      marker.on('click', () => {
        if (onSelectReport) {
          onSelectReport(report)
        }
      })

      markersRef.current[report.id] = marker
      bounds.extend([report.latitude, report.longitude])
    })

    if (reports.length > 0 && !selectedReportId) {
      map.fitBounds(bounds, { padding: [48, 48], maxZoom: 15 })
    }
  }, [reports, selectedReportId, onSelectReport])

  // Center on selected report
  useEffect(() => {
    if (!selectedReportId || !mapInstanceRef.current) return
    const report = reports.find((r) => r.id === selectedReportId)
    if (report) {
      mapInstanceRef.current.flyTo([report.latitude, report.longitude], 16, { duration: 1.2 })
      markersRef.current[report.id]?.openPopup()
    }
  }, [selectedReportId, reports])

  return (
    <div
      role="region"
      aria-label="Interactive incidents and found locations map"
      className="relative w-full rounded-xl overflow-hidden border border-border shadow-xs"
    >
      <div ref={mapContainerRef} style={{ height, width: '100%' }} />

      {/* Floating Fit All Action Button */}
      {reports.length > 0 && (
        <div className="absolute top-3 right-3 z-[1000]">
          <button
            type="button"
            onClick={fitAllBounds}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-card/95 hover:bg-card text-foreground text-xs font-semibold rounded-lg shadow-md border border-border backdrop-blur-xs transition-colors cursor-pointer"
            title="Fit all markers in view"
            aria-label="Fit all report locations in view"
          >
            <Focus className="w-3.5 h-3.5 text-primary" />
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
