import {
  collection,
  doc,
  getDocs,
  setDoc,
  updateDoc,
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
 * Retrieve reports cached in browser localStorage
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
 * Public Finder submission (create-only, validated)
 * Transmits concurrently to:
 * 1. Local browser storage
 * 2. Cross-device Vite dev server sync API (/api/reports)
 * 3. Remote Firebase Firestore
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
  // Generate random unique ID without requiring remote auth
  const newReportRef = doc(collection(db, REPORTS_COLLECTION))
  const reportId =
    newReportRef.id ||
    'rep_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7)
  const now = new Date().toISOString()

  const newReport: LocationReport = {
    id: reportId,
    elderlyId: reportData.elderlyId,
    elderlyName: reportData.elderlyName,
    qrToken: reportData.qrToken,
    latitude: reportData.latitude,
    longitude: reportData.longitude,
    ...(reportData.accuracy !== undefined && Number.isFinite(reportData.accuracy)
      ? { accuracy: reportData.accuracy }
      : {}),
    finderMessage: reportData.finderMessage ?? '',
    status: 'pending',
    createdAt: now,
  }

  // 1. Immediately persist to localStorage
  saveLocationReportLocally(newReport)

  // 2. Cross-device sync: POST to Vite dev API so caregiver PC receives report over Wi-Fi
  try {
    await fetch('/api/reports', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(newReport),
    })
  } catch (apiErr) {
    console.warn('Cross-device reports API POST warning:', apiErr)
  }

  // 3. Concurrently attempt Firestore write with timeout
  try {
    await Promise.race([
      setDoc(newReportRef, {
        ...newReport,
        _serverTimestamp: serverTimestamp(),
      }),
      new Promise((_, reject) =>
        setTimeout(() => reject(new Error('Firestore write timeout')), 2500),
      ),
    ])
  } catch (firestoreErr) {
    console.warn(
      'Firestore report write skipped/unauthenticated; persisted locally and via cross-device sync:',
      firestoreErr,
    )
  }

  return reportId
}

/**
 * Fetch cross-device reports from the Vite dev server API (/api/reports).
 * Returns null if the endpoint is unavailable or returns non-JSON (e.g. production hosting).
 */
const fetchApiReports = async (): Promise<LocationReport[] | null> => {
  if (typeof fetch === 'undefined') return null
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
 * Caregiver fetch of all location reports
 */
export const getLocationReports = async (): Promise<LocationReport[]> => {
  const apiReports = (await fetchApiReports()) ?? []

  let firestoreReports: LocationReport[] = []
  try {
    const q = query(collection(db, REPORTS_COLLECTION), orderBy('createdAt', 'desc'))
    const snapshot = await Promise.race([
      getDocs(q),
      new Promise<null>((_, reject) =>
        setTimeout(() => reject(new Error('Firestore fetch timeout')), 2000),
      ),
    ])
    if (snapshot) {
      firestoreReports = snapshot.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<LocationReport, 'id'>),
      }))
    }
  } catch {
    // Graceful fallback if Firestore unauthenticated or offline
  }

  const local = getLocalLocationReports()
  return mergeReportArrays(getInitialStarterReports(), local, apiReports, firestoreReports)
}

/**
 * Real-time listener for incoming location reports (Caregiver Dashboard & Reports Map)
 * Synchronizes from:
 * 1. Vite server cross-device API (/api/reports) via lightweight 1.5s polling
 * 2. Local window events and storage changes
 * 3. Firestore onSnapshot real-time listener (when available)
 */
export const subscribeToLocationReports = (
  callback: (reports: LocationReport[]) => void,
  onError?: (error: Error) => void,
  onInitialSync?: () => void,
): (() => void) => {
  let apiReports: LocationReport[] = []
  let firestoreReports: LocationReport[] = []
  let isUnsubscribed = false
  let lastBroadcastSignature = ''
  let hasNotifiedInitialSync = false

  const broadcast = () => {
    if (isUnsubscribed) return
    const local = getLocalLocationReports()
    const merged = mergeReportArrays(
      getInitialStarterReports(),
      local,
      apiReports,
      firestoreReports,
    )
    const signature = JSON.stringify(merged)
    if (signature === lastBroadcastSignature) return
    lastBroadcastSignature = signature
    callback(merged)
  }

  // Initial broadcast with local cached/mock data
  broadcast()

  // 1. Cross-device poll from Vite API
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

  void syncFromApi()
  const intervalId = setInterval(() => {
    void syncFromApi()
  }, 1500)

  // 2. Local window event listener
  const handleLocalUpdate = () => {
    broadcast()
    void syncFromApi()
  }
  const handleReportsCleared = () => {
    apiReports = []
    firestoreReports = []
    broadcast()
  }
  window.addEventListener('safetrack_reports_updated', handleLocalUpdate)
  window.addEventListener('safetrack_reports_cleared', handleReportsCleared)
  window.addEventListener('safetrack-elderly-updated', handleLocalUpdate)
  window.addEventListener('storage', handleLocalUpdate)

  // 3. Remote Firestore onSnapshot listener (only when authenticated per firestore.rules)
  let unsubscribeFirestore = () => {}
  if (auth.currentUser) {
    try {
      const q = query(collection(db, REPORTS_COLLECTION), orderBy('createdAt', 'desc'))
      unsubscribeFirestore = onSnapshot(
        q,
        (snapshot) => {
          firestoreReports = snapshot.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<LocationReport, 'id'>),
          }))
          broadcast()
        },
        (error) => {
          console.warn('Firestore location reports listener warning:', error)
          broadcast()
          if (onError) {
            onError(error)
          }
        },
      )
    } catch (err) {
      console.warn('Firestore onSnapshot init error:', err)
    }
  }

  return () => {
    isUnsubscribed = true
    clearInterval(intervalId)
    window.removeEventListener('safetrack_reports_updated', handleLocalUpdate)
    window.removeEventListener('safetrack_reports_cleared', handleReportsCleared)
    window.removeEventListener('safetrack-elderly-updated', handleLocalUpdate)
    window.removeEventListener('storage', handleLocalUpdate)
    unsubscribeFirestore()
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
  // 1. Update local storage immediately (upserting mock/remote records if needed)
  const updatedReport = updateLocationReportLocally(reportId, newStatus, fallbackReport)
  const now = updatedReport?.updatedAt || new Date().toISOString()

  // 2. Cross-device sync: PATCH to Vite server
  try {
    await fetch(`/api/reports/${reportId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        status: newStatus,
        updatedAt: now,
        ...(newStatus === 'resolved' ? { resolvedAt: updatedReport?.resolvedAt || now } : {}),
        ...(updatedReport ? { report: updatedReport } : {}),
      }),
    })
  } catch (apiErr) {
    console.warn('Reports API PATCH warning:', apiErr)
  }

  // 3. Skip authenticated-only Firestore update when running without Firebase Auth (e.g. Demo mode)
  if (!auth.currentUser) {
    return
  }

  // 4. Sync Firestore updateDoc in the background without blocking UI buttons for 2.5s
  const docRef = doc(db, REPORTS_COLLECTION, reportId)
  const updates: Record<string, unknown> = {
    status: newStatus,
    updatedAt: now,
    resolvedAt: newStatus === 'resolved' ? updatedReport?.resolvedAt || now : deleteField(),
  }
  void Promise.race([
    updateDoc(docRef, updates),
    new Promise((_, reject) =>
      setTimeout(() => reject(new Error('Firestore updateDoc timeout')), 2500),
    ),
  ]).catch((firestoreErr) => {
    console.warn('Firestore updateDoc skipped or offline:', firestoreErr)
  })
}

/**
 * Wipe all local, cross-device dev API, and (when authenticated) Firestore location reports.
 */
export const clearAllLocationReports = async (): Promise<void> => {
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

  try {
    await fetch('/api/reports?all=true', { method: 'DELETE' })
  } catch (apiErr) {
    console.warn('Cross-device reports API clear warning:', apiErr)
  }

  if (!auth.currentUser) {
    return
  }

  try {
    const snapshot = await Promise.race([
      getDocs(collection(db, REPORTS_COLLECTION)),
      new Promise<null>((_, reject) =>
        setTimeout(() => reject(new Error('Firestore clear fetch timeout')), 2500),
      ),
    ])
    if (snapshot && !snapshot.empty) {
      const docs = snapshot.docs
      for (let i = 0; i < docs.length; i += 400) {
        const batch = writeBatch(db)
        docs.slice(i, i + 400).forEach((d) => batch.delete(d.ref))
        await Promise.race([
          batch.commit(),
          new Promise((_, reject) =>
            setTimeout(() => reject(new Error('Firestore clear batch timeout')), 2500),
          ),
        ])
      }
    }
  } catch (firestoreErr) {
    console.warn('Firestore reports clear warning:', firestoreErr)
  }
}

/**
 * Restore built-in starter sample location reports after clearing.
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
