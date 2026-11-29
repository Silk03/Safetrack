import React, { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Shield, Lock, Mail, ArrowRight, UserCheck } from 'lucide-react'
import { Button } from '../../components/ui/Button'
import { Input } from '../../components/ui/Input'
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '../../components/ui/Card'
import { useAuth } from '../../context/AuthContext'

export function LoginPage() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const { login, loading } = useAuth()
  const navigate = useNavigate()

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!email || !password) {
      setError('Please provide both email and password.')
      return
    }
    setError('')
    try {
      await login(email, password)
      navigate('/dashboard')
    } catch {
      setError('Invalid caregiver credentials. Please try again.')
    }
  }

  const handleDemoLogin = async () => {
    setError('')
    await login('caregiver@safetrack.org', 'demo1234')
    navigate('/dashboard')
  }

  return (
    <div className="flex min-h-screen items-center justify-center p-4 bg-slate-50 dark:bg-slate-950">
      <div className="w-full max-w-md space-y-6">
        {/* SafeTrack Brand Header */}
        <div className="text-center space-y-2">
          <div className="inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-primary text-primary-foreground shadow-md mb-2">
            <Shield className="h-6 w-6" />
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">SafeTrack</h1>
          <p className="text-sm text-muted-foreground max-w-xs mx-auto">
            Caregiver Portal &bull; Emergency Identification & Found Location Reporting
          </p>
        </div>

        {/* Login Card */}
        <Card className="shadow-lg border-border">
          <CardHeader>
            <CardTitle>Caregiver Sign In</CardTitle>
            <CardDescription>Enter your caregiver account credentials to manage profiles and monitor alerts.</CardDescription>
          </CardHeader>
          <CardContent>
            {error && (
              <div className="mb-4 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 p-3 text-xs font-medium text-red-700 dark:text-red-400">
                {error}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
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
                />
                <Lock className="absolute right-3 top-9 h-4 w-4 text-muted-foreground pointer-events-none" />
              </div>

              <Button type="submit" variant="primary" className="w-full mt-2" isLoading={loading}>
                Sign In to Caregiver Portal
                <ArrowRight className="h-4 w-4 ml-1" />
              </Button>
            </form>

            <div className="mt-6 pt-6 border-t border-border">
              <div className="rounded-lg bg-muted/50 p-3 text-center space-y-2">
                <p className="text-xs text-muted-foreground">
                  <strong>Phase 1 UI Mode:</strong> Want to test without creating a Firebase user yet?
                </p>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="w-full bg-card hover:bg-accent"
                  onClick={handleDemoLogin}
                  isLoading={loading}
                >
                  <UserCheck className="h-4 w-4 text-primary mr-1" />
                  Continue as Demo Caregiver
                </Button>
              </div>
            </div>
          </CardContent>
        </Card>

        <p className="text-center text-xs text-muted-foreground">
          SafeTrack respects data privacy and handles all elderly information in compliance with security guidelines.
        </p>
      </div>
    </div>
  )
}
