import { useEffect, useRef } from 'react'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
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

    return () => {
      map.remove()
      mapInstanceRef.current = null
    }
  }, [])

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

      // Pin color based on status
      const pinBg = isPending ? '#dc2626' : report.status === 'contacted' ? '#d97706' : '#16a34a'
      const pinBorder = isSelected ? '#1e40af' : '#ffffff'

      const customIcon = L.divIcon({
        className: 'custom-map-pin',
        html: `
          <div style="
            background-color: ${pinBg};
            width: 28px;
            height: 28px;
            border-radius: 50% 50% 50% 0;
            transform: rotate(-45deg);
            border: 3px solid ${pinBorder};
            box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.2);
            display: flex;
            align-items: center;
            justify-content: center;
            ${isPending ? 'animation: bounce 1.5s infinite;' : ''}
          ">
            <div style="
              width: 8px;
              height: 8px;
              background-color: #fff;
              border-radius: 50%;
              transform: rotate(45deg);
            "></div>
          </div>
        `,
        iconSize: [28, 28],
        iconAnchor: [14, 28],
        popupAnchor: [0, -28],
      })

      const marker = L.marker([report.latitude, report.longitude], { icon: customIcon }).addTo(map)

      marker.bindPopup(`
        <div style="padding: 4px; font-family: Inter, sans-serif;">
          <strong style="display: block; font-size: 14px; margin-bottom: 4px;">${report.elderlyName}</strong>
          <span style="font-size: 12px; color: #475569; display: block; margin-bottom: 6px;">
            Status: <b>${report.status.toUpperCase()}</b>
          </span>
          <p style="font-size: 11px; margin: 0 0 6px 0; color: #334155;">
            ${report.finderMessage ? `"${report.finderMessage}"` : 'No message provided'}
          </p>
          <a
            href="https://www.google.com/maps?q=${report.latitude},${report.longitude}"
            target="_blank"
            rel="noopener noreferrer"
            style="color: #2563eb; font-size: 11px; text-decoration: underline;"
          >
            Open in Google Maps &rarr;
          </a>
        </div>
      `)

      marker.on('click', () => {
        if (onSelectReport) {
          onSelectReport(report)
        }
      })

      markersRef.current[report.id] = marker
      bounds.extend([report.latitude, report.longitude])
    })

    if (reports.length > 0 && !selectedReportId) {
      map.fitBounds(bounds, { padding: [40, 40], maxZoom: 15 })
    }
  }, [reports, selectedReportId, onSelectReport])

  // Center on selected report
  useEffect(() => {
    if (!selectedReportId || !mapInstanceRef.current) return
    const report = reports.find((r) => r.id === selectedReportId)
    if (report) {
      mapInstanceRef.current.setView([report.latitude, report.longitude], 16, { animate: true })
      markersRef.current[report.id]?.openPopup()
    }
  }, [selectedReportId, reports])

  return (
    <div className="relative w-full rounded-xl overflow-hidden border border-border shadow-xs">
      <div ref={mapContainerRef} style={{ height, width: '100%' }} />
      <div className="absolute bottom-2 right-2 z-[1000] bg-card/90 backdrop-blur-xs px-2.5 py-1 rounded-md text-[11px] text-muted-foreground border border-border">
        Leaflet | &copy; OpenStreetMap
      </div>
    </div>
  )
}
