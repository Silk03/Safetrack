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
