import {
  collection,
  doc,
  getDocs,
  getDoc,
  writeBatch,
  query,
  orderBy,
  onSnapshot,
  serverTimestamp,
} from 'firebase/firestore'
import { db } from '../firebase/firebase'
import type { ElderlyProfile, PublicElderlyView, QrStatus } from '../../types'

const ELDERLY_COLLECTION = 'elderly'
const PUBLIC_COLLECTION = 'public_profiles'

/**
 * Fetch all elderly profiles once
 */
export const getElderlyList = async (): Promise<ElderlyProfile[]> => {
  const q = query(collection(db, ELDERLY_COLLECTION), orderBy('createdAt', 'desc'))
  const snapshot = await getDocs(q)
  return snapshot.docs.map((d) => ({
    id: d.id,
    ...(d.data() as Omit<ElderlyProfile, 'id'>),
  }))
}

/**
 * Real-time listener for elderly profiles collection
 */
export const subscribeToElderlyList = (
  callback: (profiles: ElderlyProfile[]) => void,
  onError?: (error: Error) => void,
): (() => void) => {
  try {
    const q = query(collection(db, ELDERLY_COLLECTION), orderBy('createdAt', 'desc'))
    return onSnapshot(
      q,
      (snapshot) => {
        const list = snapshot.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<ElderlyProfile, 'id'>),
        }))
        callback(list)
      },
      (error) => {
        console.warn('Firestore elderly subscription notice:', error)
        if (onError) {
          onError(error)
        } else {
          // If no error callback, invoke callback with empty array to avoid hanging loaders
          callback([])
        }
      },
    )
  } catch (err) {
    console.warn('Failed to initialize Firestore listener:', err)
    const errorObj = err instanceof Error ? err : new Error(String(err))
    if (onError) onError(errorObj)
    else callback([])
    return () => {}
  }
}

/**
 * Fetch single elderly profile by ID
 */
export const getElderlyById = async (id: string): Promise<ElderlyProfile | null> => {
  const docRef = doc(db, ELDERLY_COLLECTION, id)
  const snapshot = await getDoc(docRef)
  if (!snapshot.exists()) return null
  return { id: snapshot.id, ...(snapshot.data() as Omit<ElderlyProfile, 'id'>) }
}

/**
 * Atomically create private profile in /elderly AND public projection in /public_profiles/{qrToken}
 */
export const createElderlyProfile = async (
  profileData: Omit<ElderlyProfile, 'id' | 'createdAt' | 'updatedAt'>,
): Promise<ElderlyProfile> => {
  const batch = writeBatch(db)
  const newDocRef = doc(collection(db, ELDERLY_COLLECTION))
  const now = new Date().toISOString()

  const fullProfile: ElderlyProfile = {
    ...profileData,
    id: newDocRef.id,
    createdAt: now,
    updatedAt: now,
  }

  // 1. Private record
  batch.set(newDocRef, {
    ...fullProfile,
    _serverTimestamp: serverTimestamp(),
  })

  // 2. Sanitized public projection keyed by unguessable qrToken
  const publicData: PublicElderlyView = {
    fullName: fullProfile.fullName,
    photoUrl: fullProfile.photoUrl || '',
    emergencyContactName: fullProfile.emergencyContactName,
    emergencyContactPhone: fullProfile.emergencyContactPhone,
    assistanceInstructions: fullProfile.assistanceInstructions,
    qrStatus: fullProfile.qrStatus,
  }
  const publicDocRef = doc(db, PUBLIC_COLLECTION, fullProfile.qrToken)
  batch.set(publicDocRef, publicData)

  // Commit both writes atomically
  await batch.commit()

  return fullProfile
}

/**
 * Update elderly profile and synchronize changed public fields
 */
export const updateElderlyProfile = async (
  id: string,
  updates: Partial<ElderlyProfile>,
  currentQrToken?: string,
): Promise<void> => {
  const batch = writeBatch(db)
  const docRef = doc(db, ELDERLY_COLLECTION, id)
  const now = new Date().toISOString()

  batch.update(docRef, {
    ...updates,
    updatedAt: now,
  })

  // Synchronize public fields if token is available
  const token = updates.qrToken || currentQrToken
  if (token) {
    const publicDocRef = doc(db, PUBLIC_COLLECTION, token)
    const publicUpdates: Partial<PublicElderlyView> = {}
    if (updates.fullName !== undefined) publicUpdates.fullName = updates.fullName
    if (updates.photoUrl !== undefined) publicUpdates.photoUrl = updates.photoUrl
    if (updates.emergencyContactName !== undefined)
      publicUpdates.emergencyContactName = updates.emergencyContactName
    if (updates.emergencyContactPhone !== undefined)
      publicUpdates.emergencyContactPhone = updates.emergencyContactPhone
    if (updates.assistanceInstructions !== undefined)
      publicUpdates.assistanceInstructions = updates.assistanceInstructions
    if (updates.qrStatus !== undefined) publicUpdates.qrStatus = updates.qrStatus

    if (Object.keys(publicUpdates).length > 0) {
      batch.update(publicDocRef, publicUpdates)
    }
  }

  await batch.commit()
}

/**
 * Toggle or update QR status atomically across private and public documents
 */
export const updateQrStatusInFirestore = async (
  elderlyId: string,
  qrToken: string,
  newStatus: QrStatus,
): Promise<void> => {
  const batch = writeBatch(db)
  const now = new Date().toISOString()

  batch.update(doc(db, ELDERLY_COLLECTION, elderlyId), {
    qrStatus: newStatus,
    updatedAt: now,
  })
  batch.update(doc(db, PUBLIC_COLLECTION, qrToken), {
    qrStatus: newStatus,
  })

  await batch.commit()
}

/**
 * Revoke old QR token and issue replacement token atomically
 */
export const replaceQrTokenInFirestore = async (
  elderlyId: string,
  oldToken: string,
  newToken: string,
  profile: ElderlyProfile,
): Promise<void> => {
  const batch = writeBatch(db)
  const now = new Date().toISOString()

  // 1. Update private record
  batch.update(doc(db, ELDERLY_COLLECTION, elderlyId), {
    qrToken: newToken,
    qrStatus: 'active',
    updatedAt: now,
  })

  // 2. Revoke old public token
  try {
    batch.update(doc(db, PUBLIC_COLLECTION, oldToken), {
      qrStatus: 'deactivated',
    })
  } catch {
    // If old token didn't exist in public collection, proceed
  }

  // 3. Create new public projection
  const newPublicData: PublicElderlyView = {
    fullName: profile.fullName,
    photoUrl: profile.photoUrl || '',
    emergencyContactName: profile.emergencyContactName,
    emergencyContactPhone: profile.emergencyContactPhone,
    assistanceInstructions: profile.assistanceInstructions,
    qrStatus: 'active',
  }
  batch.set(doc(db, PUBLIC_COLLECTION, newToken), newPublicData)

  await batch.commit()
}

/**
 * Delete elderly profile and its associated public projection
 */
export const deleteElderlyProfile = async (id: string, qrToken: string): Promise<void> => {
  const batch = writeBatch(db)
  batch.delete(doc(db, ELDERLY_COLLECTION, id))
  if (qrToken) {
    batch.delete(doc(db, PUBLIC_COLLECTION, qrToken))
  }
  await batch.commit()
}
