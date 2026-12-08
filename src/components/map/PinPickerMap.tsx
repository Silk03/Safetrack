import { useEffect, useRef, useState } from 'react'
import L from 'leaflet'
import { Crosshair, Move, Maximize2, Minimize2, Search, MapPin } from 'lucide-react'
import {
  OSM_TILE_OPTIONS,
  OSM_TILE_URL,
  SHARED_LEAFLET_MAP_OPTIONS,
  observeMapResize,
} from './leafletConfig'

interface NominatimResult {
  place_id: number
  display_name: string
  lat: string
  lon: string
}

interface PinPickerMapProps {
  latitude: number
  longitude: number
  accuracy?: number
  onPinChange: (lat: number, lng: number) => void
  height?: string
  expandedHeight?: string
}

/**
 * Interactive Leaflet map that lets a finder visually verify their GPS pin
 * and drag or tap anywhere on the map to adjust it to their exact street spot.
 */
export function PinPickerMap({
  latitude,
  longitude,
  accuracy,
  onPinChange,
  height = '260px',
  expandedHeight = '400px',
}: PinPickerMapProps) {
  const containerRef = useRef<HTMLDivElement>(null)
  const mapRef = useRef<L.Map | null>(null)
  const markerRef = useRef<L.Marker | null>(null)
  const circleRef = useRef<L.Circle | null>(null)
  const onPinChangeRef = useRef(onPinChange)
  const isManualPinUpdateRef = useRef(false)
  const hasUserAdjustedViewRef = useRef(false)
  const isProgrammaticMoveRef = useRef(false)
  const [isExpanded, setIsExpanded] = useState(false)
  const [searchQuery, setSearchQuery] = useState('')
  const [searchResults, setSearchResults] = useState<NominatimResult[]>([])
  const [isSearching, setIsSearching] = useState(false)
  const [searchMessage, setSearchMessage] = useState<string | null>(null)

  useEffect(() => {
    onPinChangeRef.current = onPinChange
  }, [onPinChange])

  // Initialize Leaflet map once
  useEffect(() => {
    const container = containerRef.current
    if (!container || mapRef.current) return

    const initialZoom = accuracy && accuracy > 1000 ? 13 : 17
    const map = L.map(container, {
      ...SHARED_LEAFLET_MAP_OPTIONS,
      center: [latitude, longitude],
      zoom: initialZoom,
    })

    L.tileLayer(OSM_TILE_URL, {
      ...OSM_TILE_OPTIONS,
      attribution: '&copy; OpenStreetMap',
    }).addTo(map)

    const pinIcon = L.divIcon({
      className: 'safetrack-picker-pin',
      html: `
        <div style="width: 32px; height: 32px; display: flex; align-items: center; justify-content: center;">
          <div class="safetrack-picker-pin-head" style="
            width: 28px;
            height: 28px;
            border-radius: 50% 50% 50% 0;
            transform: rotate(-45deg);
            display: flex;
            align-items: center;
            justify-content: center;
          ">
            <div style="width: 8px; height: 8px; border-radius: 50%; background: currentColor;" class="text-primary-foreground"></div>
          </div>
        </div>
      `,
      iconSize: [32, 32],
      iconAnchor: [16, 30],
    })

    const marker = L.marker([latitude, longitude], {
      icon: pinIcon,
      draggable: true,
    }).addTo(map)

    marker.on('dragend', () => {
      const pos = marker.getLatLng()
      isManualPinUpdateRef.current = true
      onPinChangeRef.current(pos.lat, pos.lng)
    })

    map.on('click', (e: L.LeafletMouseEvent) => {
      marker.setLatLng(e.latlng)
      isManualPinUpdateRef.current = true
      onPinChangeRef.current(e.latlng.lat, e.latlng.lng)
    })

    map.on('zoomstart dragstart', () => {
      if (!isProgrammaticMoveRef.current) {
        hasUserAdjustedViewRef.current = true
      }
    })

    const circle = L.circle([latitude, longitude], {
      radius: accuracy && accuracy > 0 ? Math.min(accuracy, 2000) : 15,
      className: 'safetrack-accuracy-circle',
      interactive: false,
    }).addTo(map)

    mapRef.current = map
    markerRef.current = marker
    circleRef.current = circle

    const stopObservingResize = observeMapResize(container, map)

    return () => {
      stopObservingResize()
      map.remove()
      mapRef.current = null
      markerRef.current = null
      circleRef.current = null
      isManualPinUpdateRef.current = false
      hasUserAdjustedViewRef.current = false
      isProgrammaticMoveRef.current = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Sync marker, accuracy radius, and view whenever external coordinates refine
  useEffect(() => {
    const map = mapRef.current
    const marker = markerRef.current
    const circle = circleRef.current
    if (!map || !marker || !circle) return

    const nextLatLng = L.latLng(latitude, longitude)
    const prevLatLng = marker.getLatLng()
    const movedMeters = prevLatLng.distanceTo(nextLatLng)

    marker.setLatLng(nextLatLng)
    circle.setLatLng(nextLatLng)
    circle.setRadius(accuracy && accuracy > 0 ? Math.min(accuracy, 2000) : 15)

    // Preserve zoom and viewport when the user themselves dragged or tapped the pin
    if (isManualPinUpdateRef.current) {
      isManualPinUpdateRef.current = false
      return
    }

    // Pan smoothly only for automatic GPS refinement jumps
    if (movedMeters > 12) {
      isProgrammaticMoveRef.current = true
      if (hasUserAdjustedViewRef.current) {
        if (movedMeters > 250) {
          map.panTo(nextLatLng, { animate: true })
        }
      } else {
        const targetZoom = accuracy && accuracy > 1000 ? 13 : Math.max(map.getZoom(), 17)
        map.setView(nextLatLng, targetZoom, { animate: true })
      }
      requestAnimationFrame(() => {
        isProgrammaticMoveRef.current = false
      })
    }
  }, [latitude, longitude, accuracy])

  const handleRecenter = () => {
    const map = mapRef.current
    if (!map) return
    const idealZoom = accuracy && accuracy > 1000 ? 13 : Math.max(map.getZoom(), 17)
    isProgrammaticMoveRef.current = true
    map.stop()
    map.flyTo([latitude, longitude], idealZoom, { duration: 0.6 })
    map.once('moveend', () => {
      isProgrammaticMoveRef.current = false
    })
  }

  const lastSearchAtRef = useRef(0)

  const handleSearchPlace = async () => {
    const query = searchQuery.trim()
    if (!query) {
      setSearchMessage('Enter a town, barangay, or landmark name to search.')
      setSearchResults([])
      return
    }

    const now = Date.now()
    if (now - lastSearchAtRef.current < 1000) {
      setSearchMessage('Please wait a moment before searching again.')
      return
    }
    lastSearchAtRef.current = now

    setIsSearching(true)
    setSearchMessage(null)
    try {
      let data: NominatimResult[] | null = null

      if (!import.meta.env.DEV) {
        try {
          const proxyRes = await fetch(`/api/geocode?q=${encodeURIComponent(query)}`, {
            headers: { Accept: 'application/json' },
          })
          const contentType = proxyRes.headers.get('content-type') || ''
          if (proxyRes.ok && contentType.includes('application/json')) {
            data = (await proxyRes.json()) as NominatimResult[]
          }
        } catch {
          // Fall back to direct Nominatim below
        }
      }

      if (!data) {
        const res = await fetch(
          `https://nominatim.openstreetmap.org/search?format=json&limit=5&q=${encodeURIComponent(query)}`,
          { headers: { Accept: 'application/json' } },
        )
        if (!res.ok) {
          throw new Error(`Search failed (${res.status})`)
        }
        data = (await res.json()) as NominatimResult[]
      }

      if (!Array.isArray(data) || data.length === 0) {
        setSearchResults([])
        setSearchMessage('No matching places found. Try a town or landmark name, or tap the map directly.')
      } else {
        setSearchResults(data)
      }
    } catch {
      setSearchResults([])
      setSearchMessage('Place search is temporarily unavailable. You can zoom and tap directly on the map.')
    } finally {
      setIsSearching(false)
    }
  }

  const handleSelectSearchResult = (result: NominatimResult) => {
    const lat = Number(result.lat)
    const lng = Number(result.lon)
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return

    const map = mapRef.current
    const marker = markerRef.current
    const circle = circleRef.current
    const nextLatLng = L.latLng(lat, lng)

    if (marker && circle && map) {
      marker.setLatLng(nextLatLng)
      circle.setLatLng(nextLatLng)
      circle.setRadius(15)
      isManualPinUpdateRef.current = true
      isProgrammaticMoveRef.current = true
      hasUserAdjustedViewRef.current = true
      map.stop()
      map.setView(nextLatLng, 16, { animate: true })
      map.once('moveend', () => {
        isProgrammaticMoveRef.current = false
      })
    }

    setSearchResults([])
    setSearchMessage(null)
    onPinChangeRef.current(lat, lng)
  }

  return (
    <div className="space-y-2">
      {/* Place / Town / Landmark Search */}
      <div className="space-y-1.5">
        <div className="flex items-center gap-1.5">
          <div className="relative flex-1">
            <Search className="w-3.5 h-3.5 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value)
                if (searchMessage) setSearchMessage(null)
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault()
                  void handleSearchPlace()
                }
              }}
              placeholder="Search town, barangay, or landmark (e.g. Calumpit)..."
              aria-label="Search town, barangay, or landmark on map"
              className="w-full min-h-[44px] pl-8 pr-3 py-2 text-xs rounded-lg border border-input bg-card text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            />
          </div>
          <button
            type="button"
            onClick={() => void handleSearchPlace()}
            disabled={isSearching}
            className="min-h-[44px] px-3 rounded-lg bg-secondary text-secondary-foreground hover:bg-muted border border-border text-xs font-semibold transition-colors disabled:opacity-50 cursor-pointer shrink-0"
          >
            {isSearching ? 'Searching...' : 'Find'}
          </button>
        </div>

        {searchMessage && (
          <p className="text-[11px] text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900 rounded-lg px-2.5 py-1.5">
            {searchMessage}
          </p>
        )}

        {searchResults.length > 0 && (
          <ul
            role="listbox"
            aria-label="Matching map locations"
            className="rounded-lg border border-border bg-card divide-y divide-border shadow-sm max-h-44 overflow-y-auto"
          >
            {searchResults.map((result) => (
              <li key={result.place_id}>
                <button
                  type="button"
                  onClick={() => handleSelectSearchResult(result)}
                  className="w-full min-h-[44px] px-3 py-2 text-left text-xs text-foreground hover:bg-muted flex items-start gap-2 transition-colors cursor-pointer"
                >
                  <MapPin className="w-3.5 h-3.5 text-primary shrink-0 mt-0.5" />
                  <span className="leading-snug">{result.display_name}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div
        className="relative isolate z-0 w-full rounded-xl overflow-hidden border border-border bg-muted/30 transition-[height] duration-200"
        style={{ height: isExpanded ? expandedHeight : height }}
      >
        <div
          ref={containerRef}
          className="w-full h-full z-0"
          role="region"
          aria-label="Pin verification map. Tap or drag marker to adjust your exact location."
        />

        <div className="absolute top-2 right-2 z-[1000] flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setIsExpanded((prev) => !prev)}
            className="min-h-[44px] min-w-[44px] px-2.5 py-1.5 rounded-lg bg-card/95 backdrop-blur-xs border border-border shadow-sm text-[11px] font-semibold text-foreground hover:bg-muted transition-colors inline-flex items-center justify-center cursor-pointer"
            title={isExpanded ? 'Collapse map' : 'Expand map'}
            aria-label={isExpanded ? 'Collapse map size' : 'Expand map size'}
          >
            {isExpanded ? (
              <Minimize2 className="w-3.5 h-3.5 text-primary" />
            ) : (
              <Maximize2 className="w-3.5 h-3.5 text-primary" />
            )}
          </button>

          <button
            type="button"
            onClick={handleRecenter}
            className="min-h-[44px] min-w-[44px] px-2.5 py-1.5 rounded-lg bg-card/95 backdrop-blur-xs border border-border shadow-sm text-[11px] font-semibold text-foreground hover:bg-muted transition-colors inline-flex items-center gap-1 cursor-pointer"
            title="Center map on pin"
            aria-label="Center map on pin"
          >
            <Crosshair className="w-3.5 h-3.5 text-primary" />
            <span>Center</span>
          </button>
        </div>
      </div>

      <p className="text-[11px] text-muted-foreground flex items-center gap-1.5">
        <Move className="w-3.5 h-3.5 text-primary shrink-0" />
        <span>Verify the pin above. Tap the map or drag the red pin if you need to adjust the exact spot.</span>
      </p>
    </div>
  )
}
