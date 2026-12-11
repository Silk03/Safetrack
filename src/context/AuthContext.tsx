import React, { useState, useEffect } from 'react'
import type { CaregiverUser } from '../types'
import { AuthContext } from '../hooks/useAuth'
import {
  loginWithFirebase,
  logoutWithFirebase,
  registerWithFirebase,
  resetPasswordWithFirebase,
  subscribeToAuthChanges,
  signInAnonymouslyWithFirebase,
} from '../services/firebase/authService'

const DEMO_SESSION_KEY = 'safetrack_demo_session'

const DEMO_CAREGIVER: CaregiverUser = {
  uid: 'demo-caregiver-01',
  email: 'caregiver@safetrack.org',
  displayName: 'Maria Santos (Demo)',
  role: 'caregiver',
}

function hasDemoSession(): boolean {
  if (typeof window === 'undefined') return false
  try {
    return localStorage.getItem(DEMO_SESSION_KEY) === 'true'
  } catch {
    return false
  }
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<CaregiverUser | null>(() =>
    hasDemoSession() ? DEMO_CAREGIVER : null,
  )
  const [loading, setLoading] = useState(() => !hasDemoSession())

  useEffect(() => {
    if (hasDemoSession()) {
      return
    }

    // Fallback safety timeout so app never hangs on verifying session
    const timer = setTimeout(() => {
      setLoading(false)
    }, 2000)

    // Subscribe to real Firebase Auth state changes
    const unsubscribe = subscribeToAuthChanges((currentUser) => {
      clearTimeout(timer)
      setUser(currentUser)
      setLoading(false)
    })

    return () => {
      clearTimeout(timer)
      unsubscribe()
    }
  }, [])

  const login = async (email: string, pass: string): Promise<boolean> => {
    setLoading(true)
    try {
      localStorage.removeItem(DEMO_SESSION_KEY)
      const loggedUser = await loginWithFirebase(email, pass)
      setUser(loggedUser)
      return true
    } finally {
      setLoading(false)
    }
  }

  const register = async (
    email: string,
    pass: string,
    displayName: string,
  ): Promise<boolean> => {
    setLoading(true)
    try {
      localStorage.removeItem(DEMO_SESSION_KEY)
      const newUser = await registerWithFirebase(email, pass, displayName)
      setUser(newUser)
      return true
    } finally {
      setLoading(false)
    }
  }

  const resetPassword = async (email: string): Promise<void> => {
    await resetPasswordWithFirebase(email)
  }

  const logout = async (): Promise<void> => {
    localStorage.removeItem(DEMO_SESSION_KEY)
    try {
      await logoutWithFirebase()
    } catch {
      // Clean up local state regardless
    }
    setUser(null)
  }

  const loginDemo = () => {
    localStorage.setItem(DEMO_SESSION_KEY, 'true')
    setUser(DEMO_CAREGIVER)
    setLoading(false)
    // Only attempt anonymous Firebase Auth when explicitly enabled in Firebase Console
    if (import.meta.env.VITE_ENABLE_DEMO_ANON_AUTH === 'true') {
      signInAnonymouslyWithFirebase().catch(() => {})
    }
  }

  const isDemoMode = user?.uid === DEMO_CAREGIVER.uid

  return (
    <AuthContext.Provider
      value={{ user, isDemoMode, loading, login, register, resetPassword, logout, loginDemo }}
    >
      {children}
    </AuthContext.Provider>
  )
}
