import type { ElderlyProfile, LocationReport } from '../types'

/**
 * PHASE 1 MOCK DATA
 * Note: Clearly labeled mock data for initial UI layout and preview testing.
 * Will be replaced by Firebase Firestore services in Phase 2 & 3.
 */

export const MOCK_ELDERLY_PROFILES: ElderlyProfile[] = [
  {
    id: 'eld-001',
    fullName: 'Lourdes Santos',
    dateOfBirth: '1948-05-14',
    gender: 'Female',
    photoUrl: 'https://images.unsplash.com/photo-1544005313-94ddf0286df2?auto=format&fit=crop&w=300&q=80',
    privateAddress: '124 Rizal St., San Jose, Bulacan',
    emergencyContactName: 'Maria Santos (Daughter)',
    emergencyContactPhone: '+63 917 123 4567',
    assistanceInstructions:
      'Lourdes has mild cognitive impairment and easily gets confused in crowded places. Please speak gently and offer a chair while contacting Maria.',
    safetyNotes: 'Hard of hearing on the left ear; carries hypertension maintenance meds in her pouch.',
    qrToken: 'st-tok-a9f83e1c-4b2a-4f51-b8ef-88a213e89c10',
    qrStatus: 'active',
    createdAt: '2026-10-15T08:30:00Z',
    updatedAt: '2026-11-20T14:15:00Z',
  },
  {
    id: 'eld-002',
    fullName: 'Ramon Dela Cruz',
    dateOfBirth: '1945-11-22',
    gender: 'Male',
    photoUrl: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=300&q=80',
    privateAddress: '78 Mabini Ave., Malolos, Bulacan',
    emergencyContactName: 'Carlos Dela Cruz (Son)',
    emergencyContactPhone: '+63 920 987 6543',
    assistanceInstructions:
      'Ramon speaks Tagalog and English. He tends to wander towards bus stations. Please keep him in a safe, shaded spot until his son arrives.',
    safetyNotes: 'Diabetic; may need sips of water if standing for prolonged periods.',
    qrToken: 'st-tok-e7b39a44-1182-4299-90bc-3ef991ac4471',
    qrStatus: 'active',
    createdAt: '2026-10-18T10:00:00Z',
    updatedAt: '2026-11-22T09:40:00Z',
  },
  {
    id: 'eld-003',
    fullName: 'Esperanza Reyes',
    dateOfBirth: '1950-02-10',
    gender: 'Female',
    photoUrl: 'https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?auto=format&fit=crop&w=300&q=80',
    privateAddress: '45 Luna St., Guiguinto, Bulacan',
    emergencyContactName: 'Dr. Anna Reyes (Niece)',
    emergencyContactPhone: '+63 918 555 7890',
    assistanceInstructions:
      'Esperanza wears glasses and walks with a cane. If she seems anxious, reassurance about her family on the way helps calm her.',
    safetyNotes: 'Allergic to penicillin. Has pacemaker.',
    qrToken: 'st-tok-cc451890-8e12-4201-9a7c-619bf183f092',
    qrStatus: 'active',
    createdAt: '2026-11-01T11:20:00Z',
    updatedAt: '2026-11-15T16:00:00Z',
  },
  {
    id: 'eld-004',
    fullName: 'Danilo Bautista',
    dateOfBirth: '1942-08-30',
    gender: 'Male',
    photoUrl: undefined,
    privateAddress: '88 Bonifacio Dr., Baliuag, Bulacan',
    emergencyContactName: 'Grace Bautista (Wife)',
    emergencyContactPhone: '+63 927 333 4455',
    assistanceInstructions:
      'Danilo may not remember his home address. Please contact Grace immediately and avoid asking too many rapid questions.',
    safetyNotes: 'Asthmatic; carries inhaler in front jacket pocket.',
    qrToken: 'st-tok-99a41b2c-33dd-451a-83b9-110294fc6b04',
    qrStatus: 'deactivated',
    createdAt: '2026-09-10T09:15:00Z',
    updatedAt: '2026-10-05T12:00:00Z',
  },
]

export const MOCK_LOCATION_REPORTS: LocationReport[] = [
  {
    id: 'rep-101',
    elderlyId: 'eld-001',
    elderlyName: 'Lourdes Santos',
    qrToken: 'st-tok-a9f83e1c-4b2a-4f51-b8ef-88a213e89c10',
    latitude: 14.8358,
    longitude: 120.8142,
    accuracy: 12,
    finderMessage:
      'Found sitting near the 7-Eleven outside Malolos Town Plaza. She seems fine but confused about which jeepney to take.',
    status: 'pending',
    createdAt: new Date(Date.now() - 1000 * 60 * 18).toISOString(), // 18 mins ago
  },
  {
    id: 'rep-102',
    elderlyId: 'eld-002',
    elderlyName: 'Ramon Dela Cruz',
    qrToken: 'st-tok-e7b39a44-1182-4299-90bc-3ef991ac4471',
    latitude: 14.8524,
    longitude: 120.8219,
    accuracy: 8,
    finderMessage:
      'Mr. Ramon was spotted at the central bus terminal waiting shed. I gave him water and notified the security guard.',
    status: 'contacted',
    createdAt: new Date(Date.now() - 1000 * 60 * 95).toISOString(), // 95 mins ago
  },
  {
    id: 'rep-103',
    elderlyId: 'eld-003',
    elderlyName: 'Esperanza Reyes',
    qrToken: 'st-tok-cc451890-8e12-4201-9a7c-619bf183f092',
    latitude: 14.8291,
    longitude: 120.8356,
    accuracy: 15,
    finderMessage:
      'She was waiting by St. Augustine Parish courtyard. Her niece arrived and safely assisted her home.',
    status: 'resolved',
    createdAt: new Date(Date.now() - 1000 * 60 * 60 * 26).toISOString(), // 26 hours ago
    resolvedAt: new Date(Date.now() - 1000 * 60 * 60 * 24).toISOString(),
  },
]
