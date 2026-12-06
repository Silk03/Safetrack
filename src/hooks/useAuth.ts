import { createContext, useContext } from 'react'
import type { CaregiverUser } from '../types'

export interface AuthContextType {
  user: CaregiverUser | null
  loading: boolean
  login: (email: string, pass: string) => Promise<boolean>
  registerAccount: (email: string, pass: string, name: string) => Promise<boolean>
  resetPassword: (email: string) => Promise<void>
  logout: () => Promise<void>
  loginDemo: () => void
}

export const AuthContext = createContext<AuthContextType | undefined>(undefined)

/**
 * Returns the active caregiver authentication context.
 */
export function useAuth(): AuthContextType {
  const context = useContext(AuthContext)
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider')
  }
  return context
}
