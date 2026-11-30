import { doc, getDoc } from 'firebase/firestore'
import { db } from '../firebase/firebase'
import type { PublicElderlyView } from '../../types'

const PUBLIC_COLLECTION = 'public_profiles'
const DEV_HOST_IP_KEY = 'safetrack_dev_host_ip'
export const DEFAULT_LAN_IP = '192.168.1.12'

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
 * Retrieves the local Wi-Fi / LAN IP configured for phone QR scans
 */
export const getDevHostIp = (): string => {
  if (typeof window !== 'undefined') {
    const saved = localStorage.getItem(DEV_HOST_IP_KEY)
    if (saved && saved.trim()) return saved.trim()
  }
  const envIp = import.meta.env.VITE_DEV_HOST_IP
  if (envIp && envIp.trim()) return envIp.trim()
  return DEFAULT_LAN_IP
}

/**
 * Updates the local Wi-Fi / LAN IP for phone QR scans
 */
export const setDevHostIp = (ip: string): void => {
  if (typeof window !== 'undefined') {
    localStorage.setItem(DEV_HOST_IP_KEY, ip.trim())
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
    if (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1') {
      const devIp = getDevHostIp()
      const port = window.location.port ? `:${window.location.port}` : ':5173'
      const protocol = forceProtocol || window.location.protocol || 'http:'
      baseUrl = `${protocol}//${devIp}${port}/s/${qrToken}`
    } else {
      baseUrl = `${window.location.origin}/s/${qrToken}`
    }
  } else {
    baseUrl = `https://safetrack-2e32f.web.app/s/${qrToken}`
  }

  if (payload) {
    const encoded = encodePublicElderlyPayload(payload)
    if (encoded) {
      return `${baseUrl}?d=${encoded}`
    }
  }

  return baseUrl
}
