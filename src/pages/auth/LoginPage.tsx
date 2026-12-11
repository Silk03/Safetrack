import React, { useState } from 'react'
import { Navigate, useNavigate } from 'react-router-dom'
import {
  Shield,
  Lock,
  Mail,
  ArrowRight,
  UserCheck,
  UserPlus,
  Info,
  KeyRound,
  AlertTriangle,
} from 'lucide-react'
import { Button } from '../../components/ui/Button'
import { Input } from '../../components/ui/Input'
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '../../components/ui/Card'
import { ThemeToggle } from '../../components/ui/ThemeToggle'
import { useAuth } from '../../hooks/useAuth'
import { getAuthErrorMessage } from '../../services/firebase/authService'
import { getMissingFirebaseEnvVars, isFirebaseConfigured } from '../../services/firebase/firebase'

type AuthMode = 'signin' | 'reset' | 'register'

const MIN_PASSWORD_LENGTH = 8

export function LoginPage() {
  const [mode, setMode] = useState<AuthMode>('signin')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')

  const [fullName, setFullName] = useState('')
  const [registerEmail, setRegisterEmail] = useState('')
  const [registerPassword, setRegisterPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')

  const [error, setError] = useState('')
  const [successMsg, setSuccessMsg] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)

  const { user, loading, login, register, resetPassword, loginDemo } = useAuth()
  const navigate = useNavigate()
  const firebaseReady = isFirebaseConfigured()
  const missingEnvVars = firebaseReady ? [] : getMissingFirebaseEnvVars()

  if (!loading && user) {
    return <Navigate to="/dashboard" replace />
  }

  const switchMode = (nextMode: AuthMode) => {
    setMode(nextMode)
    setError('')
    setSuccessMsg('')
    setIsSubmitting(false)
    setPassword('')
    setRegisterPassword('')
    setConfirmPassword('')
  }

  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    setSuccessMsg('')

    const trimmedName = fullName.trim()
    const trimmedEmail = registerEmail.trim()

    if (!trimmedName || !trimmedEmail) {
      setError('Please provide your full name and email address.')
      return
    }

    if (registerPassword.length < MIN_PASSWORD_LENGTH) {
      setError(`Password must be at least ${MIN_PASSWORD_LENGTH} characters.`)
      return
    }

    if (registerPassword !== confirmPassword) {
      setError('Passwords do not match. Please re-enter them.')
      return
    }

    if (!firebaseReady) {
      setError(
        'Cloud authentication is not configured for this deployment. Please contact your administrator.',
      )
      return
    }

    setIsSubmitting(true)
    try {
      await register(trimmedEmail, registerPassword, trimmedName)
      navigate('/dashboard')
    } catch (err: unknown) {
      const firebaseError = err as { code?: string; message?: string }
      setError(
        firebaseError?.code
          ? getAuthErrorMessage(firebaseError.code)
          : firebaseError?.message || 'Unable to create the account. Please try again.',
      )
    } finally {
      setIsSubmitting(false)
    }
  }

  const handleSubmit = async (e: React.FormEvent) => {
    if (mode === 'register') {
      await handleRegisterSubmit(e)
      return
    }

    e.preventDefault()
    setError('')
    setSuccessMsg('')

    const trimmedEmail = email.trim()
    if (!trimmedEmail) {
      setError('Please provide your email address.')
      return
    }

    if (!firebaseReady) {
      setError(
        'Cloud authentication is not configured for this deployment. Please verify Firebase environment variables or use Demo Preview below.',
      )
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

    if (password.length < 6) {
      setError('Password must be at least 6 characters.')
      return
    }

    setIsSubmitting(true)
    try {
      await login(trimmedEmail, password)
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
    mode === 'reset'
      ? 'Reset Caregiver Password'
      : mode === 'register'
        ? 'Create Caregiver Account'
        : 'Caregiver Sign In'

  const headerDescription =
    mode === 'reset'
      ? 'Enter your registered email to receive a password reset link.'
      : mode === 'register'
        ? 'Create your caregiver account to manage seniors and alerts.'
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
            Caregiver Portal &bull; Emergency Identification &amp; Found Location Reporting
          </p>
        </div>

        {/* Missing Firebase Env Diagnostic */}
        {!firebaseReady && (
          <div
            role="alert"
            className="rounded-xl border border-amber-300 dark:border-amber-900 bg-amber-50 dark:bg-amber-950/40 p-3.5 text-xs text-amber-900 dark:text-amber-200 flex items-start gap-2.5"
          >
            <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <p className="font-bold">Cloud Sync Not Configured</p>
              <p className="leading-relaxed">
                Missing Firebase configuration ({missingEnvVars.join(', ')}). Set these environment
                variables in your hosting settings for cross-device tracking.
              </p>
            </div>
          </div>
        )}

        {/* Login / Reset / Register Card */}
        <Card className="shadow-lg border-border">
          <CardHeader className="pb-3">
            <div>
              <CardTitle className="text-lg">{headerTitle}</CardTitle>
              <CardDescription className="text-xs">{headerDescription}</CardDescription>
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
              {mode === 'register' ? (
                <>
                  <div className="relative">
                    <Input
                      label="Full name"
                      type="text"
                      placeholder="Juan Dela Cruz"
                      autoComplete="name"
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      required
                    />
                  </div>

                  <div className="relative">
                    <Input
                      label="Email"
                      type="email"
                      placeholder="caregiver@safetrack.org"
                      autoComplete="email"
                      value={registerEmail}
                      onChange={(e) => setRegisterEmail(e.target.value)}
                      className="pr-10"
                      required
                    />
                    <Mail className="absolute right-3 top-9 h-4 w-4 text-muted-foreground pointer-events-none" />
                  </div>

                  <div className="relative">
                    <Input
                      label="Password"
                      type="password"
                      placeholder="At least 8 characters"
                      autoComplete="new-password"
                      value={registerPassword}
                      onChange={(e) => setRegisterPassword(e.target.value)}
                      className="pr-10"
                      required
                    />
                    <Lock className="absolute right-3 top-9 h-4 w-4 text-muted-foreground pointer-events-none" />
                  </div>

                  <div className="relative">
                    <Input
                      label="Confirm password"
                      type="password"
                      placeholder="Re-enter your password"
                      autoComplete="new-password"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      className="pr-10"
                      required
                    />
                    <Lock className="absolute right-3 top-9 h-4 w-4 text-muted-foreground pointer-events-none" />
                  </div>
                </>
              ) : (
                <>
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
                      />
                      <Lock className="absolute right-3 top-9 h-4 w-4 text-muted-foreground pointer-events-none" />
                    </div>
                  )}
                </>
              )}

              {mode === 'signin' && (
                <div className="flex items-center justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => switchMode('register')}
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-primary hover:underline cursor-pointer min-h-[32px]"
                  >
                    <UserPlus className="h-3.5 w-3.5" />
                    <span>Create account</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => switchMode('reset')}
                    className="text-xs font-medium text-primary hover:underline cursor-pointer min-h-[32px]"
                  >
                    Forgot password?
                  </button>
                </div>
              )}

              <Button
                type="submit"
                variant="primary"
                className="w-full mt-2 min-h-[44px]"
                isLoading={isSubmitting}
              >
                {mode === 'signin' ? (
                  <>
                    <span>Sign In to Portal</span>
                    <ArrowRight className="h-4 w-4" />
                  </>
                ) : mode === 'reset' ? (
                  <>
                    <KeyRound className="h-4 w-4" />
                    <span>Send Reset Link</span>
                  </>
                ) : (
                  <>
                    <UserPlus className="h-4 w-4" />
                    <span>Create Account</span>
                  </>
                )}
              </Button>

              {mode !== 'signin' && (
                <button
                  type="button"
                  onClick={() => switchMode('signin')}
                  className="w-full text-center text-xs font-medium text-muted-foreground hover:text-foreground py-1 cursor-pointer min-h-[44px]"
                >
                  Back to Sign In
                </button>
              )}
            </form>

            {mode !== 'register' && (
              <p className="text-[11px] text-center text-muted-foreground leading-relaxed">
                New caregiver? Use Create account to register your own portal access.
              </p>
            )}

            {/* Offline Demo Access */}
            {mode === 'signin' && (
              <div className="pt-4 border-t border-border">
                <div className="rounded-xl bg-muted/40 p-3 text-center space-y-2 border border-border/60">
                  <div className="flex items-center justify-center gap-1.5 text-xs text-muted-foreground">
                    <Info className="w-3.5 h-3.5 text-primary shrink-0" />
                    <span>Local Preview Mode (no cross-device QR sync)</span>
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="w-full bg-card hover:bg-accent text-xs min-h-[44px]"
                    onClick={handleDemoLogin}
                  >
                    <UserCheck className="h-3.5 w-3.5 text-primary" />
                    <span>Continue as Demo Caregiver</span>
                  </Button>
                </div>
              </div>
            )}
          </CardContent>
        </Card>

        <p className="text-center text-xs text-muted-foreground">
          SafeTrack Confidential &bull; Secure Caregiver Portal
        </p>
      </div>
    </div>
  )
}
