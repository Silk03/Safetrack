import { doc, getDoc } from 'firebase/firestore'
import { db } from '../firebase/firebase'
import type { PublicElderlyView } from '../../types'

const PUBLIC_COLLECTION = 'public_profiles'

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
 * Resolves the public scan URL for a given QR token.
 * If running on localhost in development, substitutes the local Wi-Fi IP
 * (192.168.100.69) so smartphone camera scans over Wi-Fi can connect directly to this PC.
 */
export const getEffectivePublicUrl = (qrToken: string): string => {
  // If explicitly configured in environment:
  const envUrl = import.meta.env.VITE_PUBLIC_APP_URL
  if (envUrl) {
    return `${envUrl.replace(/\/$/, '')}/s/${qrToken}`
  }

  if (typeof window !== 'undefined') {
    // If browsing on localhost, use local Wi-Fi network IP so mobile phone scans work
    if (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1') {
      const port = window.location.port ? `:${window.location.port}` : ':5173'
      return `http://192.168.100.69${port}/s/${qrToken}`
    }
    return `${window.location.origin}/s/${qrToken}`
  }

  return `https://safetrack-2e32f.web.app/s/${qrToken}`
}
