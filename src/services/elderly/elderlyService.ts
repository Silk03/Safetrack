import {
  collection,
  doc,
  getDocs,
  getDoc,
  setDoc,
  updateDoc,
  deleteDoc,
  query,
  orderBy,
  serverTimestamp,
} from 'firebase/firestore'
import { db } from '../firebase/firebase'
import type { ElderlyProfile, PublicElderlyView, QrStatus } from '../../types'

const ELDERLY_COLLECTION = 'elderly'
const PUBLIC_COLLECTION = 'public_profiles'

export const getElderlyList = async (): Promise<ElderlyProfile[]> => {
  const q = query(collection(db, ELDERLY_COLLECTION), orderBy('createdAt', 'desc'))
  const snapshot = await getDocs(q)
  return snapshot.docs.map((d) => ({
    id: d.id,
    ...(d.data() as Omit<ElderlyProfile, 'id'>),
  }))
}

export const getElderlyById = async (id: string): Promise<ElderlyProfile | null> => {
  const docRef = doc(db, ELDERLY_COLLECTION, id)
  const snapshot = await getDoc(docRef)
  if (!snapshot.exists()) return null
  return { id: snapshot.id, ...(snapshot.data() as Omit<ElderlyProfile, 'id'>) }
}

export const createElderlyProfile = async (
  profileData: Omit<ElderlyProfile, 'id' | 'createdAt' | 'updatedAt'>,
): Promise<ElderlyProfile> => {
  const newDocRef = doc(collection(db, ELDERLY_COLLECTION))
  const now = new Date().toISOString()

  const fullProfile: ElderlyProfile = {
    ...profileData,
    id: newDocRef.id,
    createdAt: now,
    updatedAt: now,
  }

  // 1. Save confidential profile to private collection
  await setDoc(newDocRef, {
    ...fullProfile,
    _serverTimestamp: serverTimestamp(),
  })

  // 2. Save public projection to public_profiles keyed by qrToken
  const publicData: PublicElderlyView = {
    fullName: fullProfile.fullName,
    photoUrl: fullProfile.photoUrl,
    emergencyContactName: fullProfile.emergencyContactName,
    emergencyContactPhone: fullProfile.emergencyContactPhone,
    assistanceInstructions: fullProfile.assistanceInstructions,
    qrStatus: fullProfile.qrStatus,
  }
  await setDoc(doc(db, PUBLIC_COLLECTION, fullProfile.qrToken), publicData)

  return fullProfile
}

export const updateElderlyProfile = async (
  id: string,
  updates: Partial<ElderlyProfile>,
  currentQrToken?: string,
): Promise<void> => {
  const docRef = doc(db, ELDERLY_COLLECTION, id)
  const now = new Date().toISOString()

  await updateDoc(docRef, {
    ...updates,
    updatedAt: now,
  })

  // If public fields or token changed, sync to public_profiles
  const token = updates.qrToken || currentQrToken
  if (token) {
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
      await updateDoc(doc(db, PUBLIC_COLLECTION, token), publicUpdates)
    }
  }
}

export const updateQrStatusInFirestore = async (
  elderlyId: string,
  qrToken: string,
  newStatus: QrStatus,
): Promise<void> => {
  const now = new Date().toISOString()
  await updateDoc(doc(db, ELDERLY_COLLECTION, elderlyId), {
    qrStatus: newStatus,
    updatedAt: now,
  })
  await updateDoc(doc(db, PUBLIC_COLLECTION, qrToken), {
    qrStatus: newStatus,
  })
}

export const replaceQrTokenInFirestore = async (
  elderlyId: string,
  oldToken: string,
  newToken: string,
  profile: ElderlyProfile,
): Promise<void> => {
  const now = new Date().toISOString()

  // 1. Update private record
  await updateDoc(doc(db, ELDERLY_COLLECTION, elderlyId), {
    qrToken: newToken,
    qrStatus: 'active',
    updatedAt: now,
  })

  // 2. Mark old public token deactivated/revoked
  try {
    await updateDoc(doc(db, PUBLIC_COLLECTION, oldToken), {
      qrStatus: 'deactivated',
    })
  } catch {
    // If old token didn't exist, proceed
  }

  // 3. Create new public projection
  const newPublicData: PublicElderlyView = {
    fullName: profile.fullName,
    photoUrl: profile.photoUrl,
    emergencyContactName: profile.emergencyContactName,
    emergencyContactPhone: profile.emergencyContactPhone,
    assistanceInstructions: profile.assistanceInstructions,
    qrStatus: 'active',
  }
  await setDoc(doc(db, PUBLIC_COLLECTION, newToken), newPublicData)
}

export const deleteElderlyProfile = async (id: string, qrToken: string): Promise<void> => {
  await deleteDoc(doc(db, ELDERLY_COLLECTION, id))
  try {
    await deleteDoc(doc(db, PUBLIC_COLLECTION, qrToken))
  } catch {
    // Ignore if already absent
  }
}
