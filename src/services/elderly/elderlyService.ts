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
import { auth, db } from '../firebase/firebase'
import { MOCK_ELDERLY_PROFILES } from '../../utils/mockData'
import { clearDeletedElderlyRef, removeReportsForElderly } from '../reports/reportService'
import { syncDevQrStatus } from '../qr/qrService'
import type { ElderlyProfile, PublicElderlyView, QrStatus } from '../../types'

const ELDERLY_COLLECTION = 'elderly'
const PUBLIC_COLLECTION = 'public_profiles'
const LOCAL_STORAGE_KEY = 'safetrack_elderly_local_records'

/**
 * Local storage helpers for offline resilience & demo mode
 */
export const getLocalElderlyRecords = (): ElderlyProfile[] => {
  if (typeof window === 'undefined') return MOCK_ELDERLY_PROFILES
  try {
    const raw = localStorage.getItem(LOCAL_STORAGE_KEY)
    if (raw === null) {
      localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(MOCK_ELDERLY_PROFILES))
      return MOCK_ELDERLY_PROFILES
    }
    const parsed = JSON.parse(raw) as ElderlyProfile[]
    return Array.isArray(parsed) ? parsed : MOCK_ELDERLY_PROFILES
  } catch {
    return MOCK_ELDERLY_PROFILES
  }
}

export const saveElderlyProfileLocally = (profile: ElderlyProfile): void => {
  if (typeof window === 'undefined') return
  try {
    clearDeletedElderlyRef(profile.id, profile.qrToken)
    const current = getLocalElderlyRecords()
    const index = current.findIndex((p) => p.id === profile.id || p.qrToken === profile.qrToken)
    let updated: ElderlyProfile[]
    if (index >= 0) {
      updated = [...current]
      updated[index] = profile
    } else {
      updated = [profile, ...current]
    }
    localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(updated))
    window.dispatchEvent(new Event('safetrack-elderly-updated'))
  } catch (err) {
    console.warn('Local storage write failed:', err)
  }
}

export const updateElderlyProfileLocally = (
  id: string,
  updates: Partial<ElderlyProfile>,
): void => {
  if (typeof window === 'undefined') return
  try {
    const current = getLocalElderlyRecords()
    const now = new Date().toISOString()
    const updated = current.map((p) => (p.id === id ? { ...p, ...updates, updatedAt: now } : p))
    localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(updated))
    window.dispatchEvent(new Event('safetrack-elderly-updated'))
  } catch (err) {
    console.warn('Local storage update failed:', err)
  }
}

export const deleteElderlyProfileLocally = (id: string): void => {
  if (typeof window === 'undefined') return
  try {
    const current = getLocalElderlyRecords()
    const updated = current.filter((p) => p.id !== id)
    localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(updated))
    window.dispatchEvent(new Event('safetrack-elderly-updated'))
  } catch (err) {
    console.warn('Local storage delete failed:', err)
  }
}

/**
 * Fetch all elderly profiles once
 */
export const getElderlyList = async (): Promise<ElderlyProfile[]> => {
  if (!auth.currentUser) {
    return getLocalElderlyRecords()
  }

  try {
    const q = query(collection(db, ELDERLY_COLLECTION), orderBy('createdAt', 'desc'))
    const snapshot = await getDocs(q)
    const list = snapshot.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<ElderlyProfile, 'id'>),
    }))
    if (list.length > 0) return list
  } catch {
    // fallback
  }
  return getLocalElderlyRecords()
}

/**
 * Real-time listener for elderly profiles collection with resilient local fallback
 */
export const subscribeToElderlyList = (
  callback: (profiles: ElderlyProfile[]) => void,
  onError?: (error: Error) => void,
): (() => void) => {
  // Listen for local updates so demo mode and offline creations update reactively
  const handleLocalUpdate = () => {
    callback(getLocalElderlyRecords())
  }
  if (typeof window !== 'undefined') {
    window.addEventListener('safetrack-elderly-updated', handleLocalUpdate)
  }

  if (!auth.currentUser) {
    callback(getLocalElderlyRecords())
    return () => {
      if (typeof window !== 'undefined') {
        window.removeEventListener('safetrack-elderly-updated', handleLocalUpdate)
      }
    }
  }

  try {
    const q = query(collection(db, ELDERLY_COLLECTION), orderBy('createdAt', 'desc'))
    const unsubscribeFirestore = onSnapshot(
      q,
      (snapshot) => {
        const firestoreList = snapshot.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<ElderlyProfile, 'id'>),
        }))
        if (firestoreList.length > 0) {
          // Merge Firestore records with any locally registered profiles
          const localRecords = getLocalElderlyRecords()
          const firestoreIds = new Set(firestoreList.map((f) => f.id))
          const localOnly = localRecords.filter((l) => !firestoreIds.has(l.id))
          callback([...firestoreList, ...localOnly])
        } else {
          callback(getLocalElderlyRecords())
        }
      },
      (error) => {
        console.warn('Firestore elderly subscription fallback to local records:', error)
        callback(getLocalElderlyRecords())
        if (onError) onError(error)
      },
    )

    return () => {
      if (typeof window !== 'undefined') {
        window.removeEventListener('safetrack-elderly-updated', handleLocalUpdate)
      }
      unsubscribeFirestore()
    }
  } catch (err) {
    console.warn('Failed to initialize Firestore listener, using local store:', err)
    callback(getLocalElderlyRecords())
    return () => {
      if (typeof window !== 'undefined') {
        window.removeEventListener('safetrack-elderly-updated', handleLocalUpdate)
      }
    }
  }
}

/**
 * Fetch single elderly profile by ID
 */
export const getElderlyById = async (id: string): Promise<ElderlyProfile | null> => {
  try {
    const docRef = doc(db, ELDERLY_COLLECTION, id)
    const snapshot = await getDoc(docRef)
    if (snapshot.exists()) {
      return { id: snapshot.id, ...(snapshot.data() as Omit<ElderlyProfile, 'id'>) }
    }
  } catch {
    // fallback
  }
  const local = getLocalElderlyRecords().find((p) => p.id === id)
  return local || null
}

/**
 * Atomically create private profile in /elderly AND public projection in /public_profiles/{qrToken}
 */
export const createElderlyProfile = async (
  profileData: Omit<ElderlyProfile, 'id' | 'createdAt' | 'updatedAt'>,
): Promise<ElderlyProfile> => {
  const newId = `eld-${Date.now().toString(36)}-${Math.random().toString(36).substring(2, 6)}`
  const now = new Date().toISOString()

  const fullProfile: ElderlyProfile = {
    ...profileData,
    id: newId,
    createdAt: now,
    updatedAt: now,
  }

  // 1. Always update local storage first so registration works 100% reliably
  saveElderlyProfileLocally(fullProfile)
  void syncDevQrStatus(fullProfile.qrToken, fullProfile.qrStatus)

  // 2. Attempt Firestore sync in background with a 2.5s safety timeout
  try {
    const batch = writeBatch(db)
    const newDocRef = doc(db, ELDERLY_COLLECTION, newId)

    // Private record
    batch.set(newDocRef, {
      ...fullProfile,
      _serverTimestamp: serverTimestamp(),
    })

    // Sanitized public projection keyed by unguessable qrToken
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

    await Promise.race([
      batch.commit(),
      new Promise((_, reject) => setTimeout(() => reject(new Error('Firestore timeout')), 2500)),
    ])
  } catch (err) {
    console.warn('Firestore write notice (profile stored in local registry):', err)
  }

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
  updateElderlyProfileLocally(id, updates)
  if (updates.qrToken && currentQrToken && updates.qrToken !== currentQrToken) {
    void syncDevQrStatus(currentQrToken, 'deactivated', { revoked: true })
    void syncDevQrStatus(updates.qrToken, updates.qrStatus ?? 'active')
  } else if (updates.qrStatus !== undefined) {
    const token = updates.qrToken || currentQrToken
    if (token) void syncDevQrStatus(token, updates.qrStatus)
  }

  try {
    const batch = writeBatch(db)
    const docRef = doc(db, ELDERLY_COLLECTION, id)
    const now = new Date().toISOString()

    batch.update(docRef, {
      ...updates,
      updatedAt: now,
    })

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
        batch.set(publicDocRef, publicUpdates, { merge: true })
      }
    }

    await Promise.race([
      batch.commit(),
      new Promise((_, reject) => setTimeout(() => reject(new Error('Firestore timeout')), 2500)),
    ])
  } catch (err) {
    console.warn('Firestore update notice (changes synced locally):', err)
  }
}

/**
 * Toggle or update QR status atomically across private and public documents
 */
export const updateQrStatusInFirestore = async (
  elderlyId: string,
  qrToken: string,
  newStatus: QrStatus,
): Promise<void> => {
  updateElderlyProfileLocally(elderlyId, { qrStatus: newStatus })
  void syncDevQrStatus(qrToken, newStatus)

  try {
    const batch = writeBatch(db)
    const now = new Date().toISOString()

    batch.update(doc(db, ELDERLY_COLLECTION, elderlyId), {
      qrStatus: newStatus,
      updatedAt: now,
    })
    batch.set(
      doc(db, PUBLIC_COLLECTION, qrToken),
      { qrStatus: newStatus },
      { merge: true },
    )

    await Promise.race([
      batch.commit(),
      new Promise((_, reject) => setTimeout(() => reject(new Error('Firestore timeout')), 2500)),
    ])
  } catch (err) {
    console.warn('Firestore status toggle notice (synced locally):', err)
  }
}

/**
 * Archive senior profile by deactivating QR code and marking status as deactivated
 */
export const archiveElderlyProfile = async (
  elderlyId: string,
  qrToken: string,
): Promise<void> => {
  await updateQrStatusInFirestore(elderlyId, qrToken, 'deactivated')
}

/**
 * Restore an archived senior profile by reactivating QR bracelet
 */
export const restoreElderlyProfile = async (
  elderlyId: string,
  qrToken: string,
): Promise<void> => {
  await updateQrStatusInFirestore(elderlyId, qrToken, 'active')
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
  updateElderlyProfileLocally(elderlyId, { qrToken: newToken, qrStatus: 'active' })
  void syncDevQrStatus(oldToken, 'deactivated', { revoked: true })
  void syncDevQrStatus(newToken, 'active')

  try {
    const batch = writeBatch(db)
    const now = new Date().toISOString()

    // 1. Update private record
    batch.update(doc(db, ELDERLY_COLLECTION, elderlyId), {
      qrToken: newToken,
      qrStatus: 'active',
      updatedAt: now,
    })

    // 2. Revoke old public token
    batch.set(
      doc(db, PUBLIC_COLLECTION, oldToken),
      { qrStatus: 'deactivated' },
      { merge: true },
    )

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

    await Promise.race([
      batch.commit(),
      new Promise((_, reject) => setTimeout(() => reject(new Error('Firestore timeout')), 2500)),
    ])
  } catch (err) {
    console.warn('Firestore replace token notice (updated locally):', err)
  }
}

/**
 * Delete elderly profile and its associated public projection permanently
 */
export const deleteElderlyProfile = async (id: string, qrToken: string): Promise<void> => {
  deleteElderlyProfileLocally(id)
  if (qrToken) {
    void syncDevQrStatus(qrToken, 'deactivated', { deleted: true })
  }
  await removeReportsForElderly(id, qrToken)

  try {
    const batch = writeBatch(db)
    batch.delete(doc(db, ELDERLY_COLLECTION, id))
    if (qrToken) {
      batch.delete(doc(db, PUBLIC_COLLECTION, qrToken))
    }
    await Promise.race([
      batch.commit(),
      new Promise((_, reject) => setTimeout(() => reject(new Error('Firestore timeout')), 2500)),
    ])
  } catch (err) {
    console.warn('Firestore delete notice (removed locally):', err)
  }
}
