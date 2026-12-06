import React, { useState } from 'react'
import { Navigate, useNavigate } from 'react-router-dom'
import { Shield, Lock, Mail, ArrowRight, UserCheck, UserPlus, Info, KeyRound } from 'lucide-react'
import { Button } from '../../components/ui/Button'
import { Input } from '../../components/ui/Input'
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '../../components/ui/Card'
import { ThemeToggle } from '../../components/ui/ThemeToggle'
import { useAuth } from '../../hooks/useAuth'
import { getAuthErrorMessage } from '../../services/firebase/authService'

type AuthMode = 'signin' | 'register' | 'reset'

export function LoginPage() {
  const [mode, setMode] = useState<AuthMode>('signin')
  const [displayName, setDisplayName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [successMsg, setSuccessMsg] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)

  const { user, loading, login, registerAccount, resetPassword, loginDemo } = useAuth()
  const navigate = useNavigate()

  if (!loading && user) {
    return <Navigate to="/dashboard" replace />
  }

  const switchMode = (nextMode: AuthMode) => {
    setMode(nextMode)
    setError('')
    setSuccessMsg('')
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    setSuccessMsg('')

    const trimmedEmail = email.trim()
    if (!trimmedEmail) {
      setError('Please provide your email address.')
      return
    }

    if (mode === 'reset') {
      setIsSubmitting(true)
      try {
        await resetPassword(trimmedEmail)
        setSuccessMsg(
          `Password reset instructions sent to ${trimmedEmail}. Please check your inbox.`,
        )
      } catch (err: unknown) {
        const firebaseError = err as { code?: string; message?: string }
        setError(
          firebaseError?.code
            ? getAuthErrorMessage(firebaseError.code)
            : firebaseError?.message || 'Unable to send password reset email.',
        )
      } finally {
        setIsSubmitting(false)
      }
      return
    }

    if (!password) {
      setError('Please provide both email and password.')
      return
    }

    if (mode === 'register' && !displayName.trim()) {
      setError('Please provide your name or title.')
      return
    }

    if (password.length < 6) {
      setError('Password must be at least 6 characters.')
      return
    }

    setIsSubmitting(true)
    try {
      if (mode === 'register') {
        await registerAccount(trimmedEmail, password, displayName.trim())
        setSuccessMsg('Account created successfully! Redirecting...')
      } else {
        await login(trimmedEmail, password)
      }
      navigate('/dashboard')
    } catch (err: unknown) {
      const firebaseError = err as { code?: string; message?: string }
      if (firebaseError?.code) {
        setError(getAuthErrorMessage(firebaseError.code))
      } else {
        setError(firebaseError?.message || 'Authentication failed. Please check your credentials.')
      }
    } finally {
      setIsSubmitting(false)
    }
  }

  const handleDemoLogin = () => {
    setError('')
    loginDemo()
    navigate('/dashboard')
  }

  const headerTitle =
    mode === 'register'
      ? 'Register Caregiver Account'
      : mode === 'reset'
        ? 'Reset Caregiver Password'
        : 'Caregiver Sign In'

  const headerDescription =
    mode === 'register'
      ? 'Create an authorized caregiver login account.'
      : mode === 'reset'
        ? 'Enter your registered email to receive a password reset link.'
        : 'Access your caregiver dashboard to manage seniors and alerts.'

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
                <CardTitle className="text-lg">{headerTitle}</CardTitle>
                <CardDescription className="text-xs">{headerDescription}</CardDescription>
              </div>
            </div>

            {/* Mode Switcher Tabs */}
            <div className="flex rounded-lg bg-muted p-1 mt-3">
              <button
                type="button"
                onClick={() => switchMode('signin')}
                className={`flex-1 py-1.5 text-xs font-semibold rounded-md transition-all cursor-pointer ${
                  mode === 'signin'
                    ? 'bg-card text-foreground shadow-2xs'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => switchMode('register')}
                className={`flex-1 py-1.5 text-xs font-semibold rounded-md transition-all cursor-pointer ${
                  mode === 'register'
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
              <div
                role="alert"
                className="rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 p-3 text-xs font-medium text-red-700 dark:text-red-400"
              >
                {error}
              </div>
            )}

            {successMsg && (
              <div
                role="status"
                className="rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 p-3 text-xs font-medium text-emerald-800 dark:text-emerald-300"
              >
                {successMsg}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-3.5">
              {mode === 'register' && (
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
                  className="pr-10"
                  required
                />
                <Mail className="absolute right-3 top-9 h-4 w-4 text-muted-foreground pointer-events-none" />
              </div>

              {mode !== 'reset' && (
                <div className="relative">
                  <Input
                    label="Password"
                    type="password"
                    placeholder="••••••••"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="pr-10"
                    required
                    helperText={mode === 'register' ? 'Must be at least 6 characters' : undefined}
                  />
                  <Lock className="absolute right-3 top-9 h-4 w-4 text-muted-foreground pointer-events-none" />
                </div>
              )}

              {mode === 'signin' && (
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => switchMode('reset')}
                    className="text-xs font-medium text-primary hover:underline cursor-pointer"
                  >
                    Forgot password?
                  </button>
                </div>
              )}

              <Button type="submit" variant="primary" className="w-full mt-2" isLoading={isSubmitting}>
                {mode === 'register' && (
                  <>
                    <UserPlus className="h-4 w-4" />
                    <span>Create Caregiver Account</span>
                  </>
                )}
                {mode === 'signin' && (
                  <>
                    <span>Sign In to Portal</span>
                    <ArrowRight className="h-4 w-4" />
                  </>
                )}
                {mode === 'reset' && (
                  <>
                    <KeyRound className="h-4 w-4" />
                    <span>Send Reset Link</span>
                  </>
                )}
              </Button>

              {mode === 'reset' && (
                <button
                  type="button"
                  onClick={() => switchMode('signin')}
                  className="w-full text-center text-xs font-medium text-muted-foreground hover:text-foreground py-1 cursor-pointer"
                >
                  Back to Sign In
                </button>
              )}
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
                  <UserCheck className="h-3.5 w-3.5 text-primary" />
                  <span>Continue as Demo Caregiver</span>
                </Button>
              </div>
            </div>
          </CardContent>
        </Card>

        <p className="text-center text-xs text-muted-foreground">
          SafeTrack Confidential &bull; Secure Caregiver Portal
        </p>
      </div>
    </div>
  )
}
