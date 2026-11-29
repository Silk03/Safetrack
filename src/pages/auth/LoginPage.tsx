import React, { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Shield, Lock, Mail, ArrowRight, UserCheck, UserPlus, Info } from 'lucide-react'
import { Button } from '../../components/ui/Button'
import { Input } from '../../components/ui/Input'
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '../../components/ui/Card'
import { ThemeToggle } from '../../components/ui/ThemeToggle'
import { useAuth } from '../../context/AuthContext'
import { getAuthErrorMessage } from '../../services/firebase/authService'

export function LoginPage() {
  const [isRegisterMode, setIsRegisterMode] = useState(false)
  const [displayName, setDisplayName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [successMsg, setSuccessMsg] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)

  const { login, registerAccount, loginDemo } = useAuth()
  const navigate = useNavigate()

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    setSuccessMsg('')

    if (!email || !password) {
      setError('Please provide both email and password.')
      return
    }

    if (isRegisterMode && !displayName.trim()) {
      setError('Please provide your name or title.')
      return
    }

    if (password.length < 6) {
      setError('Password must be at least 6 characters.')
      return
    }

    setIsSubmitting(true)
    try {
      if (isRegisterMode) {
        await registerAccount(email, password, displayName)
        setSuccessMsg('Account created successfully! Redirecting...')
      } else {
        await login(email, password)
      }
      navigate('/dashboard')
    } catch (err: unknown) {
      setIsSubmitting(false)
      const firebaseError = err as { code?: string; message?: string }
      if (firebaseError?.code) {
        setError(getAuthErrorMessage(firebaseError.code))
      } else {
        setError(firebaseError?.message || 'Authentication failed. Please check your credentials.')
      }
    }
  }

  const handleDemoLogin = () => {
    setError('')
    loginDemo()
    navigate('/dashboard')
  }

  return (
    <div className="relative flex min-h-screen items-center justify-center p-4 bg-background transition-colors">
      {/* Floating Theme Switcher */}
      <div className="absolute top-4 right-4">
        <ThemeToggle variant="pill" />
      </div>

      <div className="w-full max-w-md space-y-6">
        {/* Brand Header */}
        <div className="text-center space-y-2">
          <div className="inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-primary text-primary-foreground shadow-md mb-2">
            <Shield className="h-6 w-6" />
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">SafeTrack</h1>
          <p className="text-xs text-muted-foreground max-w-xs mx-auto">
            Caregiver Portal &bull; Emergency Identification & Found Location Reporting
          </p>
        </div>

        {/* Login / Register Card */}
        <Card className="shadow-lg border-border">
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between">
              <div>
                <CardTitle className="text-lg">
                  {isRegisterMode ? 'Register Caregiver Account' : 'Caregiver Sign In'}
                </CardTitle>
                <CardDescription className="text-xs">
                  {isRegisterMode
                    ? 'Create an authorized caregiver login in Firebase Auth.'
                    : 'Access your caregiver dashboard to manage seniors and alerts.'}
                </CardDescription>
              </div>
            </div>

            {/* Mode Switcher Tabs */}
            <div className="flex rounded-lg bg-muted p-1 mt-3">
              <button
                type="button"
                onClick={() => {
                  setIsRegisterMode(false)
                  setError('')
                }}
                className={`flex-1 py-1.5 text-xs font-semibold rounded-md transition-all cursor-pointer ${
                  !isRegisterMode
                    ? 'bg-card text-foreground shadow-2xs'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => {
                  setIsRegisterMode(true)
                  setError('')
                }}
                className={`flex-1 py-1.5 text-xs font-semibold rounded-md transition-all cursor-pointer ${
                  isRegisterMode
                    ? 'bg-card text-foreground shadow-2xs'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                Register
              </button>
            </div>
          </CardHeader>

          <CardContent className="space-y-4 pt-2">
            {error && (
              <div className="rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 p-3 text-xs font-medium text-red-700 dark:text-red-400">
                {error}
              </div>
            )}

            {successMsg && (
              <div className="rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 p-3 text-xs font-medium text-emerald-800 dark:text-emerald-300">
                {successMsg}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-3.5">
              {isRegisterMode && (
                <Input
                  label="Caregiver Full Name"
                  placeholder="e.g. Maria Santos"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  required
                />
              )}

              <div className="relative">
                <Input
                  label="Caregiver Email"
                  type="email"
                  placeholder="caregiver@safetrack.org"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                />
                <Mail className="absolute right-3 top-9 h-4 w-4 text-muted-foreground pointer-events-none" />
              </div>

              <div className="relative">
                <Input
                  label="Password"
                  type="password"
                  placeholder="••••••••"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  helperText={isRegisterMode ? 'Must be at least 6 characters' : undefined}
                />
                <Lock className="absolute right-3 top-9 h-4 w-4 text-muted-foreground pointer-events-none" />
              </div>

              <Button type="submit" variant="primary" className="w-full mt-2" isLoading={isSubmitting}>
                {isRegisterMode ? (
                  <>
                    <UserPlus className="h-4 w-4 mr-1.5" />
                    Create Caregiver Account
                  </>
                ) : (
                  <>
                    Sign In to Portal
                    <ArrowRight className="h-4 w-4 ml-1.5" />
                  </>
                )}
              </Button>
            </form>

            {/* Offline Demo Access */}
            <div className="pt-4 border-t border-border">
              <div className="rounded-xl bg-muted/40 p-3 text-center space-y-2 border border-border/60">
                <div className="flex items-center justify-center gap-1.5 text-xs text-muted-foreground">
                  <Info className="w-3.5 h-3.5 text-primary" />
                  <span>Quick Preview Mode</span>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="w-full bg-card hover:bg-accent text-xs h-9"
                  onClick={handleDemoLogin}
                >
                  <UserCheck className="h-3.5 w-3.5 text-primary mr-1.5" />
                  Continue as Demo Caregiver
                </Button>
              </div>
            </div>
          </CardContent>
        </Card>

        <p className="text-center text-[11px] text-muted-foreground">
          Connected to Firebase Project: <span className="font-mono font-medium">safetrack-2e32f</span>
        </p>
      </div>
    </div>
  )
}
