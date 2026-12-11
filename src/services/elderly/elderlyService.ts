import {
  collection,
  doc,
  getDocs,
  getDoc,
  where,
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
import { stripUndefined } from '../../utils/firestoreData'
import { filterElderlyByCaregiver, isOwnedByCaregiver } from '../../utils/caregiverScope'
import type { ElderlyProfile, PublicElderlyView, QrStatus } from '../../types'

const ELDERLY_COLLECTION = 'elderly'
const PUBLIC_COLLECTION = 'public_profiles'
const LOCAL_STORAGE_KEY = 'safetrack_elderly_local_records'
const CLOUD_WRITE_TIMEOUT_MS = 8000

const isCloudCaregiverSession = (isDemoMode = false): boolean =>
  Boolean(auth.currentUser && !isDemoMode)

const withTimeout = async <T>(promise: Promise<T>, ms: number, message: string): Promise<T> => {
  let timer: ReturnType<typeof setTimeout> | undefined
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error(message)), ms)
      }),
    ])
  } finally {
    if (timer !== undefined) clearTimeout(timer)
  }
}

/**
 * Local storage helpers for offline preview & demo mode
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
 * Fetch all elderly profiles once for the active caregiver
 */
export const getElderlyList = async (
  caregiverId?: string,
  isDemoMode = false,
): Promise<ElderlyProfile[]> => {
  const uid = caregiverId || auth.currentUser?.uid
  if (!isCloudCaregiverSession(isDemoMode) || !uid) {
    return getLocalElderlyRecords()
  }

  const q = query(
    collection(db, ELDERLY_COLLECTION),
    where('caregiverId', '==', uid),
    orderBy('createdAt', 'desc'),
  )
  const snapshot = await getDocs(q)
  const profiles = snapshot.docs.map((d) => ({
    id: d.id,
    ...(d.data() as Omit<ElderlyProfile, 'id'>),
  }))
  return filterElderlyByCaregiver(profiles, uid)
}

/**
 * Real-time listener for elderly profiles scoped to the authenticated caregiver,
 * with local storage preview in Demo Mode.
 */
export const subscribeToElderlyList = (
  callback: (profiles: ElderlyProfile[]) => void,
  onError?: (error: Error) => void,
  caregiverId?: string,
  isDemoMode = false,
): (() => void) => {
  const activeUid = auth.currentUser?.uid
  const useCloud = !isDemoMode && Boolean(activeUid) && (!caregiverId || caregiverId === activeUid)

  if (!useCloud || !activeUid) {
    const handleLocalUpdate = () => {
      callback(getLocalElderlyRecords())
    }
    if (typeof window !== 'undefined') {
      window.addEventListener('safetrack-elderly-updated', handleLocalUpdate)
    }
    callback(getLocalElderlyRecords())
    return () => {
      if (typeof window !== 'undefined') {
        window.removeEventListener('safetrack-elderly-updated', handleLocalUpdate)
      }
    }
  }

  try {
    const q = query(
      collection(db, ELDERLY_COLLECTION),
      where('caregiverId', '==', activeUid),
      orderBy('createdAt', 'desc'),
    )
    const unsubscribeFirestore = onSnapshot(
      q,
      (snapshot) => {
        const firestoreList = snapshot.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<ElderlyProfile, 'id'>),
        }))
        callback(filterElderlyByCaregiver(firestoreList, activeUid))
      },
      (error) => {
        console.warn('Firestore elderly subscription error:', error)
        if (onError) onError(error)
      },
    )

    return () => {
      unsubscribeFirestore()
    }
  } catch (err) {
    const error = err instanceof Error ? err : new Error('Failed to subscribe to elderly records')
    if (onError) onError(error)
    return () => {}
  }
}

/**
 * Fetch single elderly profile by ID
 */
export const getElderlyById = async (
  id: string,
  isDemoMode = false,
): Promise<ElderlyProfile | null> => {
  if (isCloudCaregiverSession(isDemoMode)) {
    const docRef = doc(db, ELDERLY_COLLECTION, id)
    const snapshot = await getDoc(docRef)
    if (snapshot.exists()) {
      const profile = { id: snapshot.id, ...(snapshot.data() as Omit<ElderlyProfile, 'id'>) }
      return isOwnedByCaregiver(profile, auth.currentUser?.uid) ? profile : null
    }
    return null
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
  const cloudUid = auth.currentUser?.uid

  const fullProfile: ElderlyProfile = stripUndefined({
    ...profileData,
    caregiverId: cloudUid || profileData.caregiverId,
    id: newId,
    createdAt: now,
    updatedAt: now,
  })

  // Demo / local mode path
  if (!cloudUid) {
    saveElderlyProfileLocally(fullProfile)
    void syncDevQrStatus(fullProfile.qrToken, fullProfile.qrStatus)
    return fullProfile
  }

  // Authenticated Cloud Firestore write (must succeed so public QR exists across devices)
  const batch = writeBatch(db)
  const newDocRef = doc(db, ELDERLY_COLLECTION, newId)

  batch.set(newDocRef, stripUndefined({
    ...fullProfile,
    _serverTimestamp: serverTimestamp(),
  }))

  const publicData: PublicElderlyView = stripUndefined({
    caregiverId: cloudUid,
    fullName: fullProfile.fullName,
    photoUrl: fullProfile.photoUrl || '',
    emergencyContactName: fullProfile.emergencyContactName,
    emergencyContactPhone: fullProfile.emergencyContactPhone,
    assistanceInstructions: fullProfile.assistanceInstructions,
    qrStatus: fullProfile.qrStatus,
    deleted: false,
  })
  const publicDocRef = doc(db, PUBLIC_COLLECTION, fullProfile.qrToken)
  batch.set(publicDocRef, publicData)

  await withTimeout(
    batch.commit(),
    CLOUD_WRITE_TIMEOUT_MS,
    'Could not save senior profile to cloud database. Please check your connection and try again.',
  )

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
  const cloudUid = auth.currentUser?.uid

  if (!cloudUid) {
    updateElderlyProfileLocally(id, updates)
    if (updates.qrToken && currentQrToken && updates.qrToken !== currentQrToken) {
      void syncDevQrStatus(currentQrToken, 'deactivated', { revoked: true })
      void syncDevQrStatus(updates.qrToken, updates.qrStatus ?? 'active')
    } else if (updates.qrStatus !== undefined) {
      const token = updates.qrToken || currentQrToken
      if (token) void syncDevQrStatus(token, updates.qrStatus)
    }
    return
  }

  const batch = writeBatch(db)
  const docRef = doc(db, ELDERLY_COLLECTION, id)
  const now = new Date().toISOString()

  batch.update(docRef, stripUndefined({
    ...updates,
    caregiverId: cloudUid,
    updatedAt: now,
  }))

  const token = updates.qrToken || currentQrToken
  if (token) {
    const publicDocRef = doc(db, PUBLIC_COLLECTION, token)
    const publicUpdates: Partial<PublicElderlyView> = {
      caregiverId: cloudUid,
    }
    if (updates.fullName !== undefined) publicUpdates.fullName = updates.fullName
    if (updates.photoUrl !== undefined) publicUpdates.photoUrl = updates.photoUrl
    if (updates.emergencyContactName !== undefined)
      publicUpdates.emergencyContactName = updates.emergencyContactName
    if (updates.emergencyContactPhone !== undefined)
      publicUpdates.emergencyContactPhone = updates.emergencyContactPhone
    if (updates.assistanceInstructions !== undefined)
      publicUpdates.assistanceInstructions = updates.assistanceInstructions
    if (updates.qrStatus !== undefined) publicUpdates.qrStatus = updates.qrStatus

    batch.set(publicDocRef, stripUndefined(publicUpdates), { merge: true })
  }

  await withTimeout(
    batch.commit(),
    CLOUD_WRITE_TIMEOUT_MS,
    'Could not update senior profile in cloud database. Please retry.',
  )
}

/**
 * Toggle or update QR status atomically across private and public documents
 */
export const updateQrStatusInFirestore = async (
  elderlyId: string,
  qrToken: string,
  newStatus: QrStatus,
): Promise<void> => {
  const cloudUid = auth.currentUser?.uid

  if (!cloudUid) {
    updateElderlyProfileLocally(elderlyId, { qrStatus: newStatus })
    void syncDevQrStatus(qrToken, newStatus)
    return
  }

  const batch = writeBatch(db)
  const now = new Date().toISOString()

  batch.update(doc(db, ELDERLY_COLLECTION, elderlyId), {
    caregiverId: cloudUid,
    qrStatus: newStatus,
    updatedAt: now,
  })
  batch.set(
    doc(db, PUBLIC_COLLECTION, qrToken),
    { caregiverId: cloudUid, qrStatus: newStatus },
    { merge: true },
  )

  await withTimeout(
    batch.commit(),
    CLOUD_WRITE_TIMEOUT_MS,
    'Could not update QR status in cloud database. Please retry.',
  )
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
  const cloudUid = auth.currentUser?.uid

  if (!cloudUid) {
    updateElderlyProfileLocally(elderlyId, { qrToken: newToken, qrStatus: 'active' })
    void syncDevQrStatus(oldToken, 'deactivated', { revoked: true })
    void syncDevQrStatus(newToken, 'active')
    return
  }

  const batch = writeBatch(db)
  const now = new Date().toISOString()

  batch.update(doc(db, ELDERLY_COLLECTION, elderlyId), stripUndefined({
    caregiverId: cloudUid,
    qrToken: newToken,
    qrStatus: 'active',
    updatedAt: now,
  }))

  batch.set(
    doc(db, PUBLIC_COLLECTION, oldToken),
    { caregiverId: cloudUid, qrStatus: 'deactivated' },
    { merge: true },
  )

  const newPublicData: PublicElderlyView = stripUndefined({
    caregiverId: cloudUid,
    fullName: profile.fullName,
    photoUrl: profile.photoUrl || '',
    emergencyContactName: profile.emergencyContactName,
    emergencyContactPhone: profile.emergencyContactPhone,
    assistanceInstructions: profile.assistanceInstructions,
    qrStatus: 'active',
    deleted: false,
  })
  batch.set(doc(db, PUBLIC_COLLECTION, newToken), newPublicData)

  await withTimeout(
    batch.commit(),
    CLOUD_WRITE_TIMEOUT_MS,
    'Could not replace QR bracelet token in cloud database. Please retry.',
  )
}

/**
 * Delete elderly profile and tombstone its public projection so stale ?d= QR codes stay blocked
 */
export const deleteElderlyProfile = async (id: string, qrToken: string): Promise<void> => {
  const cloudUid = auth.currentUser?.uid

  if (!cloudUid) {
    deleteElderlyProfileLocally(id)
    if (qrToken) {
      void syncDevQrStatus(qrToken, 'deactivated', { deleted: true })
    }
    await removeReportsForElderly(id, qrToken)
    return
  }

  const batch = writeBatch(db)
  batch.delete(doc(db, ELDERLY_COLLECTION, id))
  if (qrToken) {
    // Write a scrubbed tombstone rather than deleting so stale ?d= QR stickers cannot resurrect the profile
    batch.set(doc(db, PUBLIC_COLLECTION, qrToken), {
      caregiverId: cloudUid,
      qrStatus: 'deactivated',
      deleted: true,
      fullName: '',
      photoUrl: '',
      emergencyContactName: '',
      emergencyContactPhone: '',
      assistanceInstructions: '',
    })
  }

  await withTimeout(
    batch.commit(),
    CLOUD_WRITE_TIMEOUT_MS,
    'Could not remove senior profile from cloud database. Please retry.',
  )

  await removeReportsForElderly(id, qrToken)
}
