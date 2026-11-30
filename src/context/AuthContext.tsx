import React, { createContext, useContext, useState, useEffect } from 'react'
import type { CaregiverUser } from '../types'
import {
  loginWithFirebase,
  registerCaregiverWithFirebase,
  logoutWithFirebase,
  subscribeToAuthChanges,
  signInAnonymouslyWithFirebase,
} from '../services/firebase/authService'

interface AuthContextType {
  user: CaregiverUser | null
  loading: boolean
  login: (email: string, pass: string) => Promise<boolean>
  registerAccount: (email: string, pass: string, name: string) => Promise<boolean>
  logout: () => Promise<void>
  loginDemo: () => void
}

const AuthContext = createContext<AuthContextType | undefined>(undefined)

const DEMO_CAREGIVER: CaregiverUser = {
  uid: 'demo-caregiver-01',
  email: 'caregiver@safetrack.org',
  displayName: 'Maria Santos (Demo)',
  role: 'caregiver',
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<CaregiverUser | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    // Check if demo user is active in localStorage
    const demoSession = localStorage.getItem('safetrack_demo_session')
    if (demoSession === 'true') {
      setUser(DEMO_CAREGIVER)
      setLoading(false)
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
      localStorage.removeItem('safetrack_demo_session')
      const loggedUser = await loginWithFirebase(email, pass)
      setUser(loggedUser)
      setLoading(false)
      return true
    } catch (error) {
      setLoading(false)
      throw error
    }
  }

  const registerAccount = async (email: string, pass: string, name: string): Promise<boolean> => {
    setLoading(true)
    try {
      localStorage.removeItem('safetrack_demo_session')
      const newUser = await registerCaregiverWithFirebase(email, pass, name)
      setUser(newUser)
      setLoading(false)
      return true
    } catch (error) {
      setLoading(false)
      throw error
    }
  }

  const logout = async (): Promise<void> => {
    localStorage.removeItem('safetrack_demo_session')
    try {
      await logoutWithFirebase()
    } catch {
      // Clean up local state regardless
    }
    setUser(null)
  }

  const loginDemo = () => {
    localStorage.setItem('safetrack_demo_session', 'true')
    setUser(DEMO_CAREGIVER)
    // Attempt anonymous auth in the background so Firestore rules pass seamlessly
    signInAnonymouslyWithFirebase().catch(() => {})
  }

  return (
    <AuthContext.Provider value={{ user, loading, login, registerAccount, logout, loginDemo }}>
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const context = useContext(AuthContext)
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider')
  }
  return context
}
