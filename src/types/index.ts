export type QrStatus = 'active' | 'deactivated'
export type ReportStatus = 'pending' | 'contacted' | 'resolved'

export interface ElderlyProfile {
  id: string
  caregiverId?: string
  fullName: string
  dateOfBirth: string
  gender: 'Male' | 'Female' | 'Other'
  photoUrl?: string
  privateAddress: string // Confidential - Never exposed publicly
  emergencyContactName: string
  emergencyContactPhone: string
  assistanceInstructions: string
  safetyNotes?: string
  qrToken: string // Unguessable public token for /s/:token
  qrStatus: QrStatus
  createdAt: string
  updatedAt: string
}

export interface LocationReport {
  id: string
  caregiverId?: string
  elderlyId: string
  elderlyName: string
  qrToken: string
  latitude: number
  longitude: number
  accuracy?: number
  finderMessage?: string
  status: ReportStatus
  createdAt: string
  updatedAt?: string
  resolvedAt?: string
}

// Limited DTO sent to public finders (privacy-safe, zero private PII)
export interface PublicElderlyView {
  caregiverId?: string
  fullName: string
  photoUrl?: string
  emergencyContactName: string
  emergencyContactPhone: string
  assistanceInstructions: string
  qrStatus: QrStatus
  deleted?: boolean
}

export interface CaregiverUser {
  uid: string
  email: string
  displayName: string
  role: 'caregiver'
}

export interface DashboardStats {
  totalElderly: number
  activeQrCodes: number
  totalReports: number
  pendingReports: number
}
