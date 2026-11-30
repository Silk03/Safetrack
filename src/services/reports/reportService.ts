import {
  collection,
  doc,
  getDocs,
  setDoc,
  updateDoc,
  query,
  orderBy,
  onSnapshot,
  serverTimestamp,
} from 'firebase/firestore'
import { db } from '../firebase/firebase'
import type { LocationReport, ReportStatus } from '../../types'

const REPORTS_COLLECTION = 'location_reports'

/**
 * Public Finder submission (create-only, validated)
 */
export const submitFoundLocationReport = async (reportData: {
  elderlyId: string
  elderlyName: string
  qrToken: string
  latitude: number
  longitude: number
  accuracy?: number
  finderMessage?: string
}): Promise<string> => {
  const newReportRef = doc(collection(db, REPORTS_COLLECTION))
  const now = new Date().toISOString()

  const payload = {
    ...reportData,
    id: newReportRef.id,
    status: 'pending' as ReportStatus,
    createdAt: now,
    _serverTimestamp: serverTimestamp(),
  }

  await setDoc(newReportRef, payload)
  return newReportRef.id
}

/**
 * Caregiver fetch of all location reports
 */
export const getLocationReports = async (): Promise<LocationReport[]> => {
  const q = query(collection(db, REPORTS_COLLECTION), orderBy('createdAt', 'desc'))
  const snapshot = await getDocs(q)
  return snapshot.docs.map((d) => ({
    id: d.id,
    ...(d.data() as Omit<LocationReport, 'id'>),
  }))
}

/**
 * Real-time listener for incoming location reports (Caregiver Dashboard)
 */
export const subscribeToLocationReports = (
  callback: (reports: LocationReport[]) => void,
  onError?: (error: Error) => void,
): (() => void) => {
  const q = query(collection(db, REPORTS_COLLECTION), orderBy('createdAt', 'desc'))
  return onSnapshot(
    q,
    (snapshot) => {
      const reports = snapshot.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<LocationReport, 'id'>),
      }))
      callback(reports)
    },
    (error) => {
      console.warn('Firestore location reports listener error:', error)
      if (onError) {
        onError(error)
      }
    },
  )
}

/**
 * Caregiver status update (contacted, resolved)
 */
export const updateReportStatusInFirestore = async (
  reportId: string,
  newStatus: ReportStatus,
): Promise<void> => {
  const docRef = doc(db, REPORTS_COLLECTION, reportId)
  const now = new Date().toISOString()
  const updates: Record<string, unknown> = {
    status: newStatus,
  }
  if (newStatus === 'resolved') {
    updates.resolvedAt = now
  }
  await updateDoc(docRef, updates)
}
