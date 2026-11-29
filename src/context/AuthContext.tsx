import React, { createContext, useContext, useState, useEffect } from 'react'
import type { CaregiverUser } from '../types'

interface AuthContextType {
  user: CaregiverUser | null
  loading: boolean
  login: (email: string, pass: string) => Promise<boolean>
  logout: () => void
}

const AuthContext = createContext<AuthContextType | undefined>(undefined)

const DEMO_CAREGIVER: CaregiverUser = {
  uid: 'caregiver-demo-01',
  email: 'caregiver@safetrack.org',
  displayName: 'Maria Santos',
  role: 'caregiver',
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  // Phase 1: Default to authenticated demo caregiver for immediate previewing
  const [user, setUser] = useState<CaregiverUser | null>(() => {
    const saved = localStorage.getItem('safetrack_auth_mock')
    return saved ? JSON.parse(saved) : DEMO_CAREGIVER
  })
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    if (user) {
      localStorage.setItem('safetrack_auth_mock', JSON.stringify(user))
    } else {
      localStorage.removeItem('safetrack_auth_mock')
    }
  }, [user])

  const login = async (email: string, _pass: string): Promise<boolean> => {
    setLoading(true)
    // Simulate brief network delay
    await new Promise((resolve) => setTimeout(resolve, 600))
    const authenticatedUser: CaregiverUser = {
      uid: 'caregiver-demo-01',
      email: email || 'caregiver@safetrack.org',
      displayName: 'Maria Santos',
      role: 'caregiver',
    }
    setUser(authenticatedUser)
    setLoading(false)
    return true
  }

  const logout = () => {
    setUser(null)
  }

  return <AuthContext.Provider value={{ user, loading, login, logout }}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const context = useContext(AuthContext)
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider')
  }
  return context
}
