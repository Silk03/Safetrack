import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signInAnonymously,
  updateProfile,
  signOut,
  sendPasswordResetEmail,
  onAuthStateChanged,
  type User,
} from 'firebase/auth'
import { auth } from './firebase'
import type { CaregiverUser } from '../../types'

export const mapFirebaseUserToCaregiver = (user: User | null): CaregiverUser | null => {
  if (!user) return null
  return {
    uid: user.uid,
    email: user.email || '',
    displayName: user.displayName || user.email?.split('@')[0] || 'Caregiver',
    role: 'caregiver',
  }
}

export const registerWithFirebase = async (
  email: string,
  pass: string,
  displayName: string,
): Promise<CaregiverUser> => {
  const cred = await createUserWithEmailAndPassword(auth, email, pass)
  try {
    await updateProfile(cred.user, { displayName })
  } catch {
    // The account is created; a missing display name is not a blocker.
  }
  const mapped = mapFirebaseUserToCaregiver(auth.currentUser || cred.user)
  if (!mapped) throw new Error('Failed to retrieve caregiver profile.')
  return mapped
}

export const loginWithFirebase = async (email: string, pass: string): Promise<CaregiverUser> => {
  const cred = await signInWithEmailAndPassword(auth, email, pass)
  const mapped = mapFirebaseUserToCaregiver(cred.user)
  if (!mapped) throw new Error('Failed to retrieve caregiver profile.')
  return mapped
}

export const signInAnonymouslyWithFirebase = async (): Promise<CaregiverUser | null> => {
  try {
    const cred = await signInAnonymously(auth)
    return mapFirebaseUserToCaregiver(cred.user)
  } catch (err) {
    console.warn('Anonymous sign-in notice (falling back to demo state):', err)
    return null
  }
}

export const logoutWithFirebase = async (): Promise<void> => {
  await signOut(auth)
}

export const resetPasswordWithFirebase = async (email: string): Promise<void> => {
  await sendPasswordResetEmail(auth, email)
}

export const subscribeToAuthChanges = (
  callback: (user: CaregiverUser | null) => void,
): (() => void) => {
  return onAuthStateChanged(auth, (firebaseUser) => {
    callback(mapFirebaseUserToCaregiver(firebaseUser))
  })
}

export const getAuthErrorMessage = (errorCode: string): string => {
  switch (errorCode) {
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'Invalid email or password. Please verify your credentials.'
    case 'auth/email-already-in-use':
      return 'An account with this email address already exists.'
    case 'auth/weak-password':
      return 'Password should be at least 6 characters long.'
    case 'auth/invalid-email':
      return 'Please enter a valid email address.'
    case 'auth/user-disabled':
      return 'This caregiver account has been disabled.'
    case 'auth/operation-not-allowed':
      return 'Email/Password sign-in is not enabled in Firebase Console. Please enable it under Firebase Auth -> Sign-in method.'
    case 'auth/too-many-requests':
      return 'Access temporarily disabled due to multiple failed login attempts. Please try again later.'
    default:
      return 'An error occurred during authentication. Please try again.'
  }
}
