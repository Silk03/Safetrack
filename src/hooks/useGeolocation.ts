import { useState, useRef, useCallback, useEffect } from 'react'

export type LocationSource = 'gps' | 'wifi' | 'manual' | 'ip-approx'

export interface GeoCoordinates {
  lat: number
  lng: number
  accuracy?: number
  source: LocationSource
}

interface UseGeolocationResult {
  coords: GeoCoordinates | null
  isLocating: boolean
  isRefining: boolean
  isInsecureContext: boolean
  error: string | null
  notice: string | null
  captureLocation: () => void
  setManualLocation: (lat: number, lng: number) => void
  seedManualPinFromRegion: () => Promise<void>
}

const HIGH_ACCURACY_TARGET_METERS = 25
const REFINEMENT_WINDOW_MS = 8000
const INITIAL_GPS_TIMEOUT_MS = 12000
const NETWORK_GEO_TIMEOUT_MS = 8000
const DEFAULT_FALLBACK_CENTER: [number, number] = [14.8358, 120.8142]
const IP_REGION_CACHE_KEY = 'safetrack_ip_region_cache'
const IP_REGION_BACKOFF_KEY = 'safetrack_ip_region_backoff_until'
const IP_REGION_CACHE_TTL_MS = 20 * 60 * 1000
const IP_RATE_LIMIT_BACKOFF_MS = 15 * 60 * 1000

interface CachedIpRegion {
  lat: number
  lng: number
  regionLabel: string
  expiresAt: number
}

let inFlightIpRegionLookup: Promise<Omit<CachedIpRegion, 'expiresAt'> | null> | null = null

function readCachedIpRegion(): Omit<CachedIpRegion, 'expiresAt'> | null {
  if (typeof window === 'undefined') return null
  try {
    const raw = sessionStorage.getItem(IP_REGION_CACHE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as Partial<CachedIpRegion>
    if (
      typeof parsed.lat === 'number' &&
      Number.isFinite(parsed.lat) &&
      typeof parsed.lng === 'number' &&
      Number.isFinite(parsed.lng) &&
      typeof parsed.expiresAt === 'number' &&
      parsed.expiresAt > Date.now()
    ) {
      return {
        lat: parsed.lat,
        lng: parsed.lng,
        regionLabel: typeof parsed.regionLabel === 'string' ? parsed.regionLabel : '',
      }
    }
    sessionStorage.removeItem(IP_REGION_CACHE_KEY)
  } catch {
    // Ignore storage errors
  }
  return null
}

function writeCachedIpRegion(region: Omit<CachedIpRegion, 'expiresAt'>): void {
  if (typeof window === 'undefined') return
  try {
    const payload: CachedIpRegion = {
      ...region,
      expiresAt: Date.now() + IP_REGION_CACHE_TTL_MS,
    }
    sessionStorage.setItem(IP_REGION_CACHE_KEY, JSON.stringify(payload))
  } catch {
    // Ignore storage errors
  }
}

function isIpRegionRateLimited(): boolean {
  if (typeof window === 'undefined') return false
  try {
    const until = Number(sessionStorage.getItem(IP_REGION_BACKOFF_KEY))
    return Number.isFinite(until) && until > Date.now()
  } catch {
    return false
  }
}

function markIpRegionRateLimited(retryAfterHeader?: string | null): void {
  if (typeof window === 'undefined') return
  try {
    const retrySeconds = retryAfterHeader ? Number(retryAfterHeader) : NaN
    const backoffMs =
      Number.isFinite(retrySeconds) && retrySeconds > 0
        ? Math.max(retrySeconds * 1000, IP_RATE_LIMIT_BACKOFF_MS)
        : IP_RATE_LIMIT_BACKOFF_MS
    sessionStorage.setItem(IP_REGION_BACKOFF_KEY, String(Date.now() + backoffMs))
  } catch {
    // Ignore storage errors
  }
}

async function lookupIpRegionWithCache(): Promise<Omit<CachedIpRegion, 'expiresAt'> | null> {
  const cached = readCachedIpRegion()
  if (cached) return cached

  if (isIpRegionRateLimited()) return null

  if (inFlightIpRegionLookup) {
    return inFlightIpRegionLookup
  }

  inFlightIpRegionLookup = (async () => {
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), 3000)
    try {
      if (!import.meta.env.DEV) {
        try {
          const vercelRes = await fetch('/api/geo-region', {
            cache: 'no-store',
            signal: controller.signal,
          })
          const contentType = vercelRes.headers.get('content-type') || ''
          if (vercelRes.ok && contentType.includes('application/json')) {
            const vercelData = await vercelRes.json()
            if (
              vercelData?.success &&
              typeof vercelData.latitude === 'number' &&
              Number.isFinite(vercelData.latitude) &&
              typeof vercelData.longitude === 'number' &&
              Number.isFinite(vercelData.longitude)
            ) {
              const region = {
                lat: vercelData.latitude,
                lng: vercelData.longitude,
                regionLabel: typeof vercelData.city === 'string' ? vercelData.city : '',
              }
              writeCachedIpRegion(region)
              return region
            }
          }
        } catch {
          // Fall back to ipwho.is below
        }
      }

      const res = await fetch('https://ipwho.is/', {
        cache: 'no-store',
        signal: controller.signal,
      })
      if (res.status === 429) {
        markIpRegionRateLimited(res.headers.get('Retry-After'))
        return null
      }
      if (!res.ok) return null

      const data = await res.json()
      if (
        data &&
        data.success &&
        typeof data.latitude === 'number' &&
        Number.isFinite(data.latitude) &&
        typeof data.longitude === 'number' &&
        Number.isFinite(data.longitude)
      ) {
        const region = {
          lat: data.latitude,
          lng: data.longitude,
          regionLabel:
            (typeof data.city === 'string' && data.city) ||
            (typeof data.region === 'string' && data.region) ||
            '',
        }
        writeCachedIpRegion(region)
        return region
      }
    } catch {
      // Fallback to default region center
    } finally {
      clearTimeout(timer)
      inFlightIpRegionLookup = null
    }
    return null
  })()

  return inFlightIpRegionLookup
}

/**
 * Captures the most accurate device location available using watchPosition refinement,
 * OS Wi-Fi fallback, and explicit manual pin override—never silently masking coarse IP
 * estimates as accurate GPS.
 */
export function useGeolocation(): UseGeolocationResult {
  const [coords, setCoords] = useState<GeoCoordinates | null>(null)
  const [isLocating, setIsLocating] = useState(false)
  const [isRefining, setIsRefining] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  const watchIdRef = useRef<number | null>(null)
  const refineTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const bestAccuracyRef = useRef<number>(Infinity)
  const hasReceivedFixRef = useRef(false)
  const sessionIdRef = useRef(0)

  const isInsecureContext =
    typeof window !== 'undefined' && !window.isSecureContext

  const clearActiveWatch = useCallback(() => {
    if (watchIdRef.current !== null && typeof navigator !== 'undefined' && navigator.geolocation) {
      navigator.geolocation.clearWatch(watchIdRef.current)
      watchIdRef.current = null
    }
    if (refineTimerRef.current !== null) {
      clearTimeout(refineTimerRef.current)
      refineTimerRef.current = null
    }
  }, [])

  useEffect(() => {
    return () => {
      sessionIdRef.current += 1
      clearActiveWatch()
      setIsLocating(false)
      setIsRefining(false)
    }
  }, [clearActiveWatch])

  const applyReading = useCallback(
    (position: GeolocationPosition, fallbackSource: LocationSource = 'gps') => {
      const rawAccuracy = position.coords.accuracy
      const accuracy =
        typeof rawAccuracy === 'number' && !Number.isNaN(rawAccuracy)
          ? rawAccuracy
          : undefined

      const currentBest = bestAccuracyRef.current
      const incomingScore = accuracy ?? Infinity

      // Always accept the very first fix, or any subsequent fix that improves accuracy
      if (hasReceivedFixRef.current && incomingScore > currentBest) {
        return
      }

      hasReceivedFixRef.current = true
      if (incomingScore < currentBest) {
        bestAccuracyRef.current = incomingScore
      }

      const source: LocationSource =
        accuracy !== undefined && accuracy > 150 ? 'wifi' : fallbackSource

      setCoords({
        lat: position.coords.latitude,
        lng: position.coords.longitude,
        accuracy,
        source,
      })
      setError(null)
      setIsLocating(false)

      if (source === 'wifi') {
        setNotice(
          `Coarse network location detected (±${Math.round(accuracy!)}m). Waiting for GPS lock—or drag the pin on the map to your exact spot.`,
        )
      } else {
        setNotice(null)
      }
    },
    [],
  )

  const captureLocation = useCallback(() => {
    clearActiveWatch()
    sessionIdRef.current += 1
    const activeSession = sessionIdRef.current

    setError(null)
    setNotice(null)
    setIsLocating(true)
    setIsRefining(false)
    bestAccuracyRef.current = Infinity
    hasReceivedFixRef.current = false

    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setIsLocating(false)
      setError(
        'Your browser does not support GPS geolocation. Please tap "Pin Location Manually on Map" below to place your exact pin, or call the caregiver directly.',
      )
      return
    }

    if (typeof window !== 'undefined' && !window.isSecureContext) {
      setIsLocating(false)
      setError(
        'Phone GPS requires a secure HTTPS link (browsers block GPS on plain http:// addresses). Open this page over HTTPS (or run "npm run dev:https" for local Wi-Fi testing), or tap "Pin Location Manually on Map" below.',
      )
      return
    }

    const finishRefinement = () => {
      if (sessionIdRef.current !== activeSession) return
      clearActiveWatch()
      setIsRefining(false)
      setIsLocating(false)
    }

    const tryNetworkGeolocationFallback = () => {
      if (sessionIdRef.current !== activeSession) return
      navigator.geolocation.getCurrentPosition(
        (position) => {
          if (sessionIdRef.current !== activeSession) return
          applyReading(position, 'wifi')
          finishRefinement()
        },
        (fallbackErr) => {
          if (sessionIdRef.current !== activeSession) return
          finishRefinement()
          if (fallbackErr.code === fallbackErr.PERMISSION_DENIED) {
            setError(
              'Location permission was denied. Enable location access in your browser settings and tap "Retry GPS", or pin your spot manually on the map.',
            )
          } else if (fallbackErr.code === fallbackErr.TIMEOUT) {
            setError(
              'GPS signal timed out (common indoors). Step near a window and tap "Retry GPS", or pin your exact spot manually on the map.',
            )
          } else {
            setError(
              'Unable to detect device GPS coordinates. You can pin your exact location manually on the map or call the caregiver directly.',
            )
          }
        },
        {
          enableHighAccuracy: false,
          maximumAge: 30000,
          timeout: NETWORK_GEO_TIMEOUT_MS,
        },
      )
    }

    watchIdRef.current = navigator.geolocation.watchPosition(
      (position) => {
        if (sessionIdRef.current !== activeSession) return
        const isFirst = !hasReceivedFixRef.current
        applyReading(position, 'gps')

        const acc = position.coords.accuracy
        const hasTargetAccuracy =
          typeof acc === 'number' && !Number.isNaN(acc) && acc <= HIGH_ACCURACY_TARGET_METERS

        if (hasTargetAccuracy) {
          finishRefinement()
          return
        }

        if (isFirst) {
          setIsRefining(true)
          refineTimerRef.current = setTimeout(() => {
            finishRefinement()
          }, REFINEMENT_WINDOW_MS)
        }
      },
      (geoErr) => {
        if (sessionIdRef.current !== activeSession) return

        // If we already got at least one usable fix before a later watch timeout, keep it
        if (hasReceivedFixRef.current) {
          finishRefinement()
          return
        }

        clearActiveWatch()

        if (geoErr.code === geoErr.PERMISSION_DENIED) {
          setIsLocating(false)
          setIsRefining(false)
          setError(
            'Location permission was denied. Please allow location access in your browser address bar and tap "Retry GPS", or pin your spot manually on the map.',
          )
          return
        }

        // High-accuracy satellite GPS timed out or was unavailable; try OS Wi-Fi/cell positioning
        tryNetworkGeolocationFallback()
      },
      {
        enableHighAccuracy: true,
        maximumAge: 0,
        timeout: INITIAL_GPS_TIMEOUT_MS,
      },
    )
  }, [applyReading, clearActiveWatch])

  const setManualLocation = useCallback(
    (lat: number, lng: number) => {
      sessionIdRef.current += 1
      clearActiveWatch()
      setIsLocating(false)
      setIsRefining(false)
      setError(null)
      setCoords({
        lat,
        lng,
        accuracy: 10,
        source: 'manual',
      })
      setNotice(
        'Exact spot pinned on map. Drag the pin or tap the map if you need to adjust it before sending.',
      )
    },
    [clearActiveWatch],
  )

  const seedManualPinFromRegion = useCallback(async () => {
    sessionIdRef.current += 1
    const activeSession = sessionIdRef.current
    clearActiveWatch()
    setIsLocating(true)
    setIsRefining(false)
    setError(null)

    let lat = DEFAULT_FALLBACK_CENTER[0]
    let lng = DEFAULT_FALLBACK_CENTER[1]
    let regionLabel = ''

    const region = await lookupIpRegionWithCache()
    if (region) {
      lat = region.lat
      lng = region.lng
      regionLabel = region.regionLabel
    }

    if (sessionIdRef.current !== activeSession) return

    setIsLocating(false)
    setCoords({
      lat,
      lng,
      accuracy: 5000,
      source: 'ip-approx',
    })
    setNotice(
      regionLabel
        ? `Map centered near ${regionLabel} (IP estimate only—NOT GPS). Drag the pin or tap your exact street on the map before sending.`
        : 'Manual map opened. Drag the pin or tap your exact street on the map before sending.',
    )
  }, [clearActiveWatch])

  return {
    coords,
    isLocating,
    isRefining,
    isInsecureContext,
    error,
    notice,
    captureLocation,
    setManualLocation,
    seedManualPinFromRegion,
  }
}
