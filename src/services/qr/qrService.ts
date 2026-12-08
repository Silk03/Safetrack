import { doc, getDoc } from 'firebase/firestore'
import { db } from '../firebase/firebase'
import type { ElderlyProfile, PublicElderlyView, QrStatus } from '../../types'

const PUBLIC_COLLECTION = 'public_profiles'
const DEV_HOST_IP_KEY = 'safetrack_dev_host_ip'
const LOCAL_QR_STATUS_KEY = 'safetrack_qr_status_overrides'
export const DEFAULT_LAN_IP = '192.168.1.12'
const IS_DEV_SYNC_ENABLED = import.meta.env.DEV

export interface QrStatusOverride {
  qrStatus: QrStatus
  revoked?: boolean
  deleted?: boolean
  updatedAt: string
}

const readLocalQrStatusMap = (): Record<string, QrStatusOverride> => {
  if (typeof window === 'undefined') return {}
  try {
    const raw = localStorage.getItem(LOCAL_QR_STATUS_KEY)
    if (!raw) return {}
    const parsed = JSON.parse(raw)
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return parsed as Record<string, QrStatusOverride>
    }
  } catch {
    // Ignore storage read errors
  }
  return {}
}

/**
 * Reads any locally recorded status override (deactivated/revoked/deleted/reactivated) for a token.
 */
export const getLocalQrStatus = (qrToken: string): QrStatusOverride | null => {
  if (!qrToken) return null
  const map = readLocalQrStatusMap()
  return map[qrToken] ?? null
}

/**
 * Persists a status override locally so same-browser QR scans immediately reflect deactivation or revocation.
 */
export const saveLocalQrStatus = (
  qrToken: string,
  qrStatus: QrStatus,
  options?: { revoked?: boolean; deleted?: boolean; updatedAt?: string },
): QrStatusOverride => {
  const record: QrStatusOverride = {
    qrStatus,
    ...(options?.revoked ? { revoked: true } : {}),
    ...(options?.deleted ? { deleted: true } : {}),
    updatedAt: options?.updatedAt || new Date().toISOString(),
  }

  if (typeof window !== 'undefined' && qrToken) {
    try {
      const map = readLocalQrStatusMap()
      map[qrToken] = record
      localStorage.setItem(LOCAL_QR_STATUS_KEY, JSON.stringify(map))
    } catch {
      // Ignore storage write errors
    }
  }

  return record
}

/**
 * Synchronizes QR bracelet status to local storage and the dev server API (for cross-device LAN scans).
 */
export const syncDevQrStatus = async (
  qrToken: string,
  qrStatus: QrStatus,
  options?: { revoked?: boolean; deleted?: boolean },
): Promise<void> => {
  if (!qrToken) return
  const record = saveLocalQrStatus(qrToken, qrStatus, options)
  if (!IS_DEV_SYNC_ENABLED) return

  try {
    await fetch('/api/qr-status', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        qrToken,
        qrStatus: record.qrStatus,
        ...(record.revoked ? { revoked: true } : {}),
        ...(record.deleted ? { deleted: true } : {}),
        updatedAt: record.updatedAt,
      }),
    })
  } catch {
    // Expected when dev server middleware is unavailable
  }
}

/**
 * Fetches cross-device QR status from the Vite dev server API when running in dev/demo mode.
 */
export const fetchDevQrStatus = async (qrToken: string): Promise<QrStatusOverride | null> => {
  if (!IS_DEV_SYNC_ENABLED || !qrToken || typeof fetch === 'undefined') return null
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 1500)
  try {
    const res = await fetch(`/api/qr-status?token=${encodeURIComponent(qrToken)}`, {
      cache: 'no-store',
      signal: controller.signal,
    })
    if (!res.ok) return null
    const contentType = res.headers.get('content-type') || ''
    if (!contentType.includes('application/json')) return null
    const data = (await res.json()) as { success?: boolean; status?: QrStatusOverride | null }
    if (data?.success && data.status && (data.status.qrStatus === 'active' || data.status.qrStatus === 'deactivated')) {
      return data.status
    }
    return null
  } catch {
    return null
  } finally {
    clearTimeout(timer)
  }
}

const projectElderlyToPublicView = (record: ElderlyProfile): PublicElderlyView => ({
  fullName: record.fullName,
  photoUrl: record.photoUrl,
  emergencyContactName: record.emergencyContactName,
  emergencyContactPhone: record.emergencyContactPhone,
  assistanceInstructions: record.assistanceInstructions,
  qrStatus: record.qrStatus,
})

export interface ResolvePublicViewInput {
  liveDoc?: PublicElderlyView | null
  devStatus?: QrStatusOverride | null
  localOverride?: QrStatusOverride | null
  localRecord?: ElderlyProfile
  mockRecord?: ElderlyProfile
  initialDecoded?: PublicElderlyView | null
}

/**
 * Resolves the authoritative PublicElderlyView so stale ?d= QR snapshots cannot override
 * deactivated, archived, revoked, or deleted statuses from live, local, or dev sync sources.
 */
export const resolveEffectivePublicView = ({
  liveDoc,
  devStatus,
  localOverride,
  localRecord,
  mockRecord,
  initialDecoded,
}: ResolvePublicViewInput): PublicElderlyView | null => {
  let effectiveOverride: QrStatusOverride | null = null
  if (devStatus && localOverride) {
    const devTime = Date.parse(devStatus.updatedAt) || 0
    const localTime = Date.parse(localOverride.updatedAt) || 0
    effectiveOverride = localTime > devTime ? localOverride : devStatus
  } else {
    effectiveOverride = devStatus || localOverride || null
  }

  if (effectiveOverride?.deleted || liveDoc?.deleted) {
    return null
  }

  const baseView: PublicElderlyView | null =
    liveDoc ||
    (localRecord ? projectElderlyToPublicView(localRecord) : null) ||
    initialDecoded ||
    (mockRecord ? projectElderlyToPublicView(mockRecord) : null)

  if (!baseView) return null

  const authoritativeStatus: QrStatus =
    liveDoc?.qrStatus ??
    effectiveOverride?.qrStatus ??
    localRecord?.qrStatus ??
    initialDecoded?.qrStatus ??
    mockRecord?.qrStatus ??
    'active'

  return {
    ...baseView,
    qrStatus: authoritativeStatus,
  }
}

export const getPublicElderlyByToken = async (
  qrToken: string,
): Promise<PublicElderlyView | null> => {
  const docRef = doc(db, PUBLIC_COLLECTION, qrToken)
  const snapshot = await getDoc(docRef)
  if (!snapshot.exists()) return null
  return snapshot.data() as PublicElderlyView
}

/**
 * Generates an unguessable cryptographically secure token for public QR links
 */
export const generateSecureQrToken = (): string => {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    return `st-tok-${crypto.randomUUID()}`
  }
  const randomPart = Math.random().toString(36).substring(2, 15)
  const timePart = Date.now().toString(36)
  return `st-tok-${randomPart}-${timePart}`
}

/**
 * Retrieves the local Wi-Fi / LAN IP configured for phone QR scans.
 * Prefers explicit UI override -> VITE_DEV_HOST_IP -> live Vite auto-detected LAN IP -> fallback.
 */
export const getDevHostIp = (): string => {
  if (typeof window !== 'undefined') {
    const saved = localStorage.getItem(DEV_HOST_IP_KEY)
    if (saved && saved.trim()) return saved.trim()
  }
  const envIp = import.meta.env.VITE_DEV_HOST_IP
  if (envIp && envIp.trim()) return envIp.trim()
  const detectedIp = typeof __SAFE_DEV_LAN_IP__ !== 'undefined' ? __SAFE_DEV_LAN_IP__ : ''
  if (detectedIp && detectedIp.trim()) return detectedIp.trim()
  return DEFAULT_LAN_IP
}

export const getDevHttpsPort = (): string => {
  const port = typeof __SAFE_DEV_HTTPS_PORT__ !== 'undefined' ? __SAFE_DEV_HTTPS_PORT__ : ''
  return port.trim()
}

/**
 * Updates (or clears) the local Wi-Fi / LAN IP override for phone QR scans
 */
export const setDevHostIp = (ip: string): void => {
  if (typeof window !== 'undefined') {
    const cleaned = ip.trim()
    if (cleaned) {
      localStorage.setItem(DEV_HOST_IP_KEY, cleaned)
    } else {
      localStorage.removeItem(DEV_HOST_IP_KEY)
    }
    window.dispatchEvent(new Event('safetrack-host-ip-changed'))
  }
}

/**
 * Encodes a public assistance profile into a compact, URL-safe payload
 * so mobile phones scanning offline or in demo mode can resolve the senior instantly.
 * STRICT PRIVACY: NEVER encodes private home addresses or caregiver credentials.
 */
export const encodePublicElderlyPayload = (data: Partial<PublicElderlyView>): string => {
  try {
    if (!data.fullName || !data.emergencyContactPhone) return ''
    const minified = {
      n: data.fullName,
      p: data.emergencyContactPhone,
      c: data.emergencyContactName || 'Emergency Contact',
      i: data.assistanceInstructions || '',
      s: data.qrStatus || 'active',
      u: data.photoUrl || '',
    }
    const json = JSON.stringify(minified)
    const base64 = btoa(unescape(encodeURIComponent(json)))
    return base64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
  } catch {
    return ''
  }
}

/**
 * Decodes the emergency payload from the QR URL query param (?d=...)
 */
export const decodePublicElderlyPayload = (encoded: string): PublicElderlyView | null => {
  try {
    if (!encoded) return null
    let base64 = encoded.replace(/-/g, '+').replace(/_/g, '/')
    while (base64.length % 4) {
      base64 += '='
    }
    const json = decodeURIComponent(escape(atob(base64)))
    const parsed = JSON.parse(json)
    if (!parsed || !parsed.n || !parsed.p) return null
    return {
      fullName: parsed.n,
      emergencyContactPhone: parsed.p,
      emergencyContactName: parsed.c || 'Emergency Contact',
      assistanceInstructions: parsed.i || '',
      qrStatus: parsed.s || 'active',
      photoUrl: parsed.u || '',
    }
  } catch {
    return null
  }
}

/**
 * Resolves the public scan URL for a given QR token.
 * If running on localhost in development, substitutes the local Wi-Fi IP
 * (e.g. 192.168.1.12) so smartphone camera scans over Wi-Fi connect directly to this PC.
 */
export const getEffectivePublicUrl = (
  qrToken: string,
  payload?: Partial<PublicElderlyView>,
  forceProtocol?: 'http:' | 'https:',
): string => {
  let baseUrl = ''

  const envUrl = import.meta.env.VITE_PUBLIC_APP_URL
  if (envUrl) {
    baseUrl = `${envUrl.replace(/\/$/, '')}/s/${qrToken}`
  } else if (typeof window !== 'undefined') {
    const isLoopback =
      window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1'
    const devHttpsPort = getDevHttpsPort()
    const useCompanionHttps =
      !forceProtocol && window.location.protocol === 'http:' && Boolean(devHttpsPort)

    if (isLoopback) {
      const devIp = getDevHostIp()
      const protocol =
        forceProtocol || (useCompanionHttps ? 'https:' : window.location.protocol || 'http:')
      const port = useCompanionHttps
        ? `:${devHttpsPort}`
        : window.location.port
          ? `:${window.location.port}`
          : ':5173'
      baseUrl = `${protocol}//${devIp}${port}/s/${qrToken}`
    } else if (useCompanionHttps) {
      baseUrl = `https://${window.location.hostname}:${devHttpsPort}/s/${qrToken}`
    } else {
      baseUrl = `${window.location.origin}/s/${qrToken}`
    }
  } else {
    const fallbackOrigin =
      (import.meta.env.VITE_PUBLIC_APP_URL as string | undefined)?.replace(/\/$/, '') ||
      'https://safe-track-taupe.vercel.app'
    baseUrl = `${fallbackOrigin}/s/${qrToken}`
  }

  if (payload) {
    const encoded = encodePublicElderlyPayload(payload)
    if (encoded) {
      return `${baseUrl}?d=${encoded}`
    }
  }

  return baseUrl
}
