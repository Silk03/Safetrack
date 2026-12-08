import { initializeApp, getApps, getApp } from 'firebase/app'
import { getAuth } from 'firebase/auth'
import { getFirestore } from 'firebase/firestore'
import { getAnalytics, isSupported } from 'firebase/analytics'

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
  measurementId: import.meta.env.VITE_FIREBASE_MEASUREMENT_ID,
}

const REQUIRED_FIREBASE_ENV: Array<{ key: keyof typeof firebaseConfig; envName: string }> = [
  { key: 'apiKey', envName: 'VITE_FIREBASE_API_KEY' },
  { key: 'authDomain', envName: 'VITE_FIREBASE_AUTH_DOMAIN' },
  { key: 'projectId', envName: 'VITE_FIREBASE_PROJECT_ID' },
  { key: 'appId', envName: 'VITE_FIREBASE_APP_ID' },
]

const isPlaceholderValue = (value: unknown): boolean => {
  if (typeof value !== 'string') return true
  const trimmed = value.trim()
  if (!trimmed) return true
  return /Example|Placeholder|XXXX|123456789012/i.test(trimmed)
}

/**
 * Returns required Firebase environment variable names that are missing or placeholders.
 */
export const getMissingFirebaseEnvVars = (): string[] =>
  REQUIRED_FIREBASE_ENV.filter(({ key }) => isPlaceholderValue(firebaseConfig[key])).map(
    ({ envName }) => envName,
  )

/**
 * True when Firebase client SDK credentials are configured for live cloud auth & Firestore sync.
 */
export const isFirebaseConfigured = (): boolean => getMissingFirebaseEnvVars().length === 0

// Initialize Firebase only once
export const app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig)

// Services
export const auth = getAuth(app)
export const db = getFirestore(app)

// Initialize analytics safely
export const initAnalytics = async () => {
  if (typeof window !== 'undefined' && (await isSupported())) {
    return getAnalytics(app)
  }
  return null
}
