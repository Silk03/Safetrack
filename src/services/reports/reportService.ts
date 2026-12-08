import {
  collection,
  doc,
  getDocs,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  deleteField,
  query,
  orderBy,
  onSnapshot,
  serverTimestamp,
} from 'firebase/firestore'
import { auth, db } from '../firebase/firebase'
import { MOCK_LOCATION_REPORTS } from '../../utils/mockData'
import type { LocationReport, ReportStatus } from '../../types'

const REPORTS_COLLECTION = 'location_reports'
const LOCAL_REPORTS_STORAGE_KEY = 'safetrack_location_reports'
const DELETED_ELDERLY_REFS_KEY = 'safetrack_deleted_elderly_refs'
const CLEARED_MOCK_REPORTS_KEY = 'safetrack_cleared_mock_reports'
const IS_DEV_SYNC_ENABLED = import.meta.env.DEV
const CLOUD_TIMEOUT_MS = 8000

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

const areMockReportsCleared = (): boolean => {
  if (typeof window === 'undefined') return false
  try {
    return localStorage.getItem(CLEARED_MOCK_REPORTS_KEY) === 'true'
  } catch {
    return false
  }
}

export const getInitialStarterReports = (): LocationReport[] =>
  areMockReportsCleared() ? [] : MOCK_LOCATION_REPORTS

let latestKnownReports: LocationReport[] = getInitialStarterReports()

const getDeletedElderlyRefs = (): string[] => {
  if (typeof window === 'undefined') return []
  try {
    const raw = localStorage.getItem(DELETED_ELDERLY_REFS_KEY)
    if (raw) {
      const parsed = JSON.parse(raw)
      if (Array.isArray(parsed)) return parsed.filter((v): v is string => typeof v === 'string')
    }
  } catch {
    // ignore storage errors
  }
  return []
}

const saveDeletedElderlyRefs = (refs: string[]): void => {
  if (typeof window === 'undefined') return
  try {
    localStorage.setItem(DELETED_ELDERLY_REFS_KEY, JSON.stringify(Array.from(new Set(refs))))
  } catch {
    // ignore storage errors
  }
}

export const clearDeletedElderlyRef = (elderlyId?: string, qrToken?: string): void => {
  const toClear = new Set([elderlyId, qrToken].filter((v): v is string => Boolean(v)))
  if (toClear.size === 0) return
  const current = getDeletedElderlyRefs()
  const next = current.filter((ref) => !toClear.has(ref))
  if (next.length !== current.length) {
    saveDeletedElderlyRefs(next)
  }
}

const isReportDeletedForElderly = (report: LocationReport, deletedRefs: Set<string>): boolean => {
  if (deletedRefs.size === 0) return false
  return Boolean(
    (report.elderlyId && deletedRefs.has(report.elderlyId)) ||
      (report.qrToken && deletedRefs.has(report.qrToken)),
  )
}

export const removeReportsForElderly = async (
  elderlyId: string,
  qrToken?: string,
): Promise<void> => {
  const cloudUid = auth.currentUser?.uid
  if (cloudUid) {
    try {
      const q = query(collection(db, REPORTS_COLLECTION), where('caregiverId', '==', cloudUid))
      const snapshot = await withTimeout(
        getDocs(q),
        CLOUD_TIMEOUT_MS,
        'Timed out querying reports for deleted senior.',
      )
      const matchingDocs = snapshot.docs.filter((d) => {
        const data = d.data() as Partial<LocationReport>
        return (
          (elderlyId && data.elderlyId === elderlyId) ||
          (qrToken && (data.qrToken === qrToken || data.elderlyId === qrToken))
        )
      })
      for (let i = 0; i < matchingDocs.length; i += 400) {
        const batch = writeBatch(db)
        matchingDocs.slice(i, i + 400).forEach((d) => batch.delete(d.ref))
        await withTimeout(batch.commit(), CLOUD_TIMEOUT_MS, 'Timed out removing senior reports.')
      }
    } catch (err) {
      console.warn('Firestore removeReportsForElderly warning:', err)
    }
    return
  }

  const refsToMark = [elderlyId, qrToken].filter((v): v is string => Boolean(v))
  if (refsToMark.length > 0) {
    saveDeletedElderlyRefs([...getDeletedElderlyRefs(), ...refsToMark])
  }

  try {
    const existing = getLocalLocationReports()
    const filtered = existing.filter((r) => {
      if (elderlyId && r.elderlyId === elderlyId) return false
      if (qrToken && (r.qrToken === qrToken || r.elderlyId === qrToken)) return false
      return true
    })
    localStorage.setItem(LOCAL_REPORTS_STORAGE_KEY, JSON.stringify(filtered))
    latestKnownReports = latestKnownReports.filter((r) => {
      if (elderlyId && r.elderlyId === elderlyId) return false
      if (qrToken && (r.qrToken === qrToken || r.elderlyId === qrToken)) return false
      return true
    })
    window.dispatchEvent(new CustomEvent('safetrack_reports_updated'))
  } catch (err) {
    console.warn('Failed to remove local reports for deleted elderly:', err)
  }

  if (!IS_DEV_SYNC_ENABLED) return

  try {
    const params = new URLSearchParams()
    if (elderlyId) params.set('elderlyId', elderlyId)
    if (qrToken) params.set('qrToken', qrToken)
    await fetch(`/api/reports?${params.toString()}`, { method: 'DELETE' })
  } catch (apiErr) {
    console.warn('Cross-device reports API DELETE warning:', apiErr)
  }
}

/**
 * Retrieve reports cached in browser localStorage (used in Demo mode only)
 */
export const getLocalLocationReports = (): LocationReport[] => {
  try {
    const raw = localStorage.getItem(LOCAL_REPORTS_STORAGE_KEY)
    if (raw) {
      const parsed = JSON.parse(raw)
      if (Array.isArray(parsed)) {
        return parsed
      }
    }
  } catch (err) {
    console.warn('Failed to parse local location reports:', err)
  }
  return []
}

/**
 * Save or update a single report in localStorage and emit a window event
 */
export const saveLocationReportLocally = (report: LocationReport): void => {
  try {
    const existing = getLocalLocationReports()
    const idx = existing.findIndex((r) => r.id === report.id)
    if (idx >= 0) {
      existing[idx] = { ...existing[idx], ...report }
    } else {
      existing.unshift(report)
    }
    localStorage.setItem(LOCAL_REPORTS_STORAGE_KEY, JSON.stringify(existing))
    window.dispatchEvent(new CustomEvent('safetrack_reports_updated', { detail: report }))
  } catch (err) {
    console.warn('Failed to save location report to localStorage:', err)
  }
}

/**
 * Update report status in localStorage (upserting mock/remote reports if needed)
 */
export const updateLocationReportLocally = (
  reportId: string,
  newStatus: ReportStatus,
  fallbackReport?: LocationReport,
): LocationReport | null => {
  try {
    const existing = getLocalLocationReports()
    const idx = existing.findIndex((r) => r.id === reportId)
    const now = new Date().toISOString()
    const base =
      (idx >= 0 ? existing[idx] : undefined) ||
      latestKnownReports.find((r) => r.id === reportId) ||
      MOCK_LOCATION_REPORTS.find((r) => r.id === reportId) ||
      fallbackReport

    if (!base) return null

    const updated: LocationReport = {
      ...base,
      status: newStatus,
      updatedAt: now,
    }
    if (newStatus === 'resolved') {
      updated.resolvedAt = base.resolvedAt || now
    } else {
      delete updated.resolvedAt
    }

    if (idx >= 0) {
      existing[idx] = updated
    } else {
      existing.unshift(updated)
    }

    localStorage.setItem(LOCAL_REPORTS_STORAGE_KEY, JSON.stringify(existing))
    window.dispatchEvent(new CustomEvent('safetrack_reports_updated', { detail: updated }))
    return updated
  } catch (err) {
    console.warn('Failed to update report status in localStorage:', err)
    return null
  }
}

const getReportVersionTime = (report: LocationReport): number => {
  const raw = report.updatedAt || report.resolvedAt || report.createdAt
  const parsed = Date.parse(raw)
  return Number.isFinite(parsed) ? parsed : 0
}

/**
 * Deduplicate and sort report arrays by newest createdAt, preserving the most recent status update
 */
const mergeReportArrays = (...arrays: LocationReport[][]): LocationReport[] => {
  const deletedRefs = new Set(getDeletedElderlyRefs())
  const map = new Map<string, LocationReport>()

  for (const arr of arrays) {
    if (!Array.isArray(arr)) continue
    for (const r of arr) {
      if (!r || !r.id || isReportDeletedForElderly(r, deletedRefs)) continue
      const prev = map.get(r.id)
      if (!prev) {
        map.set(r.id, r)
      } else {
        const rTime = getReportVersionTime(r)
        const prevTime = getReportVersionTime(prev)
        const preferIncoming = rTime >= prevTime
        const winningStatus = preferIncoming ? r.status || prev.status : prev.status || r.status
        const merged: LocationReport = {
          ...prev,
          ...r,
          status: winningStatus,
          updatedAt: preferIncoming ? r.updatedAt || prev.updatedAt : prev.updatedAt || r.updatedAt,
        }
        if (winningStatus === 'resolved') {
          merged.resolvedAt = preferIncoming
            ? r.resolvedAt || prev.resolvedAt
            : prev.resolvedAt || r.resolvedAt
        } else {
          delete merged.resolvedAt
        }
        map.set(r.id, merged)
      }
    }
  }

  const sorted = Array.from(map.values()).sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
  )
  latestKnownReports = sorted
  return sorted
}

/**
 * Public Finder submission (create-only, schema-validated).
 * In hosted production or for live Firestore QR profiles (caregiverId present),
 * requires Firestore write confirmation and throws on failure so finders are never misled.
 */
export const submitFoundLocationReport = async (reportData: {
  caregiverId?: string
  elderlyId: string
  elderlyName: string
  qrToken: string
  latitude: number
  longitude: number
  accuracy?: number
  finderMessage?: string
}): Promise<string> => {
  if (
    !Number.isFinite(reportData.latitude) ||
    reportData.latitude < -90 ||
    reportData.latitude > 90 ||
    !Number.isFinite(reportData.longitude) ||
    reportData.longitude < -180 ||
    reportData.longitude > 180
  ) {
    throw new Error('Valid GPS coordinates are required before sending.')
  }

  const newReportRef = doc(collection(db, REPORTS_COLLECTION))
  const reportId =
    newReportRef.id ||
    'rep_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7)
  const now = new Date().toISOString()

  const newReport: LocationReport = {
    id: reportId,
    ...(reportData.caregiverId ? { caregiverId: reportData.caregiverId } : {}),
    elderlyId: reportData.elderlyId,
    elderlyName: reportData.elderlyName.slice(0, 200),
    qrToken: reportData.qrToken,
    latitude: reportData.latitude,
    longitude: reportData.longitude,
    ...(reportData.accuracy !== undefined && Number.isFinite(reportData.accuracy)
      ? { accuracy: reportData.accuracy }
      : {}),
    finderMessage: (reportData.finderMessage ?? '').slice(0, 1000),
    status: 'pending',
    createdAt: now,
  }

  const requiresCloudDelivery = Boolean(reportData.caregiverId) || !IS_DEV_SYNC_ENABLED

  if (requiresCloudDelivery) {
    if (!reportData.caregiverId) {
      throw new Error(
        'Unable to verify this bracelet with the live registry. Please call the caregiver directly using the button above.',
      )
    }

    await withTimeout(
      setDoc(newReportRef, {
        ...newReport,
        _serverTimestamp: serverTimestamp(),
      }),
      CLOUD_TIMEOUT_MS,
      'Could not reach SafeTrack servers to send your location pin. Please retry or call the caregiver directly.',
    )

    return reportId
  }

  // Dev / Demo preview mode (localStorage + Vite dev middleware)
  saveLocationReportLocally(newReport)

  try {
    await fetch('/api/reports', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(newReport),
    })
  } catch (apiErr) {
    console.warn('Cross-device reports API POST warning:', apiErr)
  }

  return reportId
}

/**
 * Fetch cross-device reports from the Vite dev server API (/api/reports).
 * Returns null outside dev mode or if the endpoint is unavailable.
 */
const fetchApiReports = async (): Promise<LocationReport[] | null> => {
  if (!IS_DEV_SYNC_ENABLED || typeof fetch === 'undefined') return null
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 1500)
  try {
    const res = await fetch('/api/reports', {
      cache: 'no-store',
      signal: controller.signal,
    })
    const contentType = res.headers.get('content-type') || ''
    if (res.ok && contentType.includes('application/json')) {
      const data = (await res.json()) as { reports?: unknown }
      if (data && Array.isArray(data.reports)) {
        return data.reports as LocationReport[]
      }
    }
  } catch {
    // Dev API unavailable or timed out
  } finally {
    clearTimeout(timer)
  }
  return null
}

/**
 * Caregiver fetch of location reports
 */
export const getLocationReports = async (
  caregiverId?: string,
  isDemoMode = false,
): Promise<LocationReport[]> => {
  const uid = caregiverId || auth.currentUser?.uid
  if (!isDemoMode && auth.currentUser && uid) {
    const q = query(
      collection(db, REPORTS_COLLECTION),
      where('caregiverId', '==', uid),
      orderBy('createdAt', 'desc'),
    )
    const snapshot = await withTimeout(
      getDocs(q),
      CLOUD_TIMEOUT_MS,
      'Timed out loading location reports.',
    )
    return snapshot.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<LocationReport, 'id'>),
    }))
  }

  const apiReports = (await fetchApiReports()) ?? []
  const local = getLocalLocationReports()
  return mergeReportArrays(getInitialStarterReports(), local, apiReports)
}

/**
 * Real-time listener for incoming location reports (Caregiver Dashboard & Reports Map).
 * Authenticated cloud caregivers receive strictly their own Firestore reports;
 * Demo Mode uses local storage + Vite dev middleware when in dev.
 */
export const subscribeToLocationReports = (
  callback: (reports: LocationReport[]) => void,
  onError?: (error: Error) => void,
  onInitialSync?: () => void,
  caregiverId?: string,
  isDemoMode = false,
): (() => void) => {
  const activeUid = auth.currentUser?.uid
  const useCloud = !isDemoMode && Boolean(activeUid) && (!caregiverId || caregiverId === activeUid)

  if (useCloud && activeUid) {
    let hasNotifiedInitialSync = false
    const notifyInitial = () => {
      if (!hasNotifiedInitialSync) {
        hasNotifiedInitialSync = true
        onInitialSync?.()
      }
    }

    try {
      const q = query(
        collection(db, REPORTS_COLLECTION),
        where('caregiverId', '==', activeUid),
        orderBy('createdAt', 'desc'),
      )
      const unsubscribeFirestore = onSnapshot(
        q,
        (snapshot) => {
          const firestoreReports = snapshot.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<LocationReport, 'id'>),
          }))
          latestKnownReports = firestoreReports
          callback(firestoreReports)
          notifyInitial()
        },
        (error) => {
          console.warn('Firestore location reports listener error:', error)
          notifyInitial()
          if (onError) {
            onError(error)
          }
        },
      )

      return () => {
        unsubscribeFirestore()
      }
    } catch (err) {
      const error = err instanceof Error ? err : new Error('Failed to subscribe to location reports')
      notifyInitial()
      if (onError) onError(error)
      return () => {}
    }
  }

  // Demo / local preview mode
  let apiReports: LocationReport[] = []
  let isUnsubscribed = false
  let lastBroadcastSignature = ''
  let hasNotifiedInitialSync = false

  const broadcast = () => {
    if (isUnsubscribed) return
    const local = getLocalLocationReports()
    const merged = mergeReportArrays(getInitialStarterReports(), local, apiReports)
    const signature = JSON.stringify(merged)
    if (signature === lastBroadcastSignature) return
    lastBroadcastSignature = signature
    callback(merged)
  }

  broadcast()

  let intervalId: ReturnType<typeof setInterval> | null = null
  const syncFromApi = async () => {
    if (isUnsubscribed) return
    const fetched = await fetchApiReports()
    if (isUnsubscribed) return
    if (fetched !== null) {
      apiReports = fetched
    }
    broadcast()
    if (!hasNotifiedInitialSync) {
      hasNotifiedInitialSync = true
      onInitialSync?.()
    }
  }

  if (IS_DEV_SYNC_ENABLED) {
    void syncFromApi()
    intervalId = setInterval(() => {
      void syncFromApi()
    }, 1500)
  } else {
    hasNotifiedInitialSync = true
    onInitialSync?.()
  }

  const handleLocalUpdate = () => {
    broadcast()
    if (IS_DEV_SYNC_ENABLED) {
      void syncFromApi()
    }
  }
  const handleReportsCleared = () => {
    apiReports = []
    broadcast()
  }
  window.addEventListener('safetrack_reports_updated', handleLocalUpdate)
  window.addEventListener('safetrack_reports_cleared', handleReportsCleared)
  window.addEventListener('safetrack-elderly-updated', handleLocalUpdate)
  window.addEventListener('storage', handleLocalUpdate)

  return () => {
    isUnsubscribed = true
    if (intervalId !== null) clearInterval(intervalId)
    window.removeEventListener('safetrack_reports_updated', handleLocalUpdate)
    window.removeEventListener('safetrack_reports_cleared', handleReportsCleared)
    window.removeEventListener('safetrack-elderly-updated', handleLocalUpdate)
    window.removeEventListener('storage', handleLocalUpdate)
  }
}

/**
 * Caregiver status update (contacted, resolved, reopened)
 */
export const updateReportStatusInFirestore = async (
  reportId: string,
  newStatus: ReportStatus,
  fallbackReport?: LocationReport,
): Promise<void> => {
  const cloudUid = auth.currentUser?.uid
  const now = new Date().toISOString()

  if (cloudUid) {
    const docRef = doc(db, REPORTS_COLLECTION, reportId)
    const updates: Record<string, unknown> = {
      status: newStatus,
      updatedAt: now,
      resolvedAt: newStatus === 'resolved' ? fallbackReport?.resolvedAt || now : deleteField(),
    }
    await withTimeout(
      updateDoc(docRef, updates),
      CLOUD_TIMEOUT_MS,
      'Could not update incident status in cloud database. Please retry.',
    )
    return
  }

  // Demo mode local + dev API sync
  const updatedReport = updateLocationReportLocally(reportId, newStatus, fallbackReport)
  const localNow = updatedReport?.updatedAt || now

  if (!IS_DEV_SYNC_ENABLED) return

  try {
    await fetch(`/api/reports/${reportId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        status: newStatus,
        updatedAt: localNow,
        ...(newStatus === 'resolved' ? { resolvedAt: updatedReport?.resolvedAt || localNow } : {}),
        ...(updatedReport ? { report: updatedReport } : {}),
      }),
    })
  } catch (apiErr) {
    console.warn('Reports API PATCH warning:', apiErr)
  }
}

/**
 * Wipe all location reports for the active caregiver (Firestore) or Demo preview (local/dev API).
 */
export const clearAllLocationReports = async (): Promise<void> => {
  const cloudUid = auth.currentUser?.uid

  if (cloudUid) {
    const q = query(collection(db, REPORTS_COLLECTION), where('caregiverId', '==', cloudUid))
    const snapshot = await withTimeout(
      getDocs(q),
      CLOUD_TIMEOUT_MS,
      'Timed out loading reports to clear.',
    )
    if (!snapshot.empty) {
      const docs = snapshot.docs
      for (let i = 0; i < docs.length; i += 400) {
        const batch = writeBatch(db)
        docs.slice(i, i + 400).forEach((d) => batch.delete(d.ref))
        await withTimeout(
          batch.commit(),
          CLOUD_TIMEOUT_MS,
          'Timed out clearing location reports.',
        )
      }
    }
    return
  }

  if (typeof window !== 'undefined') {
    try {
      localStorage.setItem(CLEARED_MOCK_REPORTS_KEY, 'true')
      localStorage.setItem(LOCAL_REPORTS_STORAGE_KEY, '[]')
      localStorage.removeItem(DELETED_ELDERLY_REFS_KEY)
    } catch (err) {
      console.warn('Failed to clear local location reports:', err)
    }
    latestKnownReports = []
    window.dispatchEvent(new CustomEvent('safetrack_reports_cleared'))
  }

  if (!IS_DEV_SYNC_ENABLED) return

  try {
    await fetch('/api/reports?all=true', { method: 'DELETE' })
  } catch (apiErr) {
    console.warn('Cross-device reports API clear warning:', apiErr)
  }
}

/**
 * Restore built-in starter sample location reports after clearing (Demo mode only).
 */
export const restoreSampleLocationReports = (): void => {
  if (typeof window === 'undefined') return
  try {
    localStorage.removeItem(CLEARED_MOCK_REPORTS_KEY)
  } catch {
    // ignore storage errors
  }
  window.dispatchEvent(new CustomEvent('safetrack_reports_updated'))
}
