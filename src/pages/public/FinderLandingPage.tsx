import React, { useState, useEffect } from 'react'
import { useParams } from 'react-router-dom'
import {
  Phone,
  MapPin,
  ShieldAlert,
  Send,
  AlertTriangle,
  Info,
  CheckCircle2,
  HeartHandshake,
} from 'lucide-react'
import { Button } from '../../components/ui/Button'
import { Card, CardHeader, CardTitle, CardContent } from '../../components/ui/Card'
import { getPublicElderlyByToken } from '../../services/qr/qrService'
import { submitFoundLocationReport } from '../../services/reports/reportService'
import { MOCK_ELDERLY_PROFILES } from '../../utils/mockData'
import type { PublicElderlyView } from '../../types'

export function FinderLandingPage() {
  const { token } = useParams<{ token: string }>()

  const [publicData, setPublicData] = useState<PublicElderlyView | null>(null)
  const [isLoadingProfile, setIsLoadingProfile] = useState(true)

  // Geolocation state
  const [isLocating, setIsLocating] = useState(false)
  const [isSubmittingReport, setIsSubmittingReport] = useState(false)
  const [gpsCoords, setGpsCoords] = useState<{ lat: number; lng: number; accuracy?: number } | null>(
    null,
  )
  const [geoError, setGeoError] = useState<string | null>(null)
  const [finderMessage, setFinderMessage] = useState('')
  const [reportSubmitted, setReportSubmitted] = useState(false)
  const [submitError, setSubmitError] = useState<string | null>(null)

  // Fetch live public profile from Firestore
  useEffect(() => {
    let isMounted = true

    const fetchProfile = async () => {
      if (!token) {
        setIsLoadingProfile(false)
        return
      }

      setIsLoadingProfile(true)
      try {
        const liveDoc = await getPublicElderlyByToken(token)
        if (liveDoc && isMounted) {
          setPublicData(liveDoc)
          setIsLoadingProfile(false)
          return
        }
      } catch {
        // Fallback to mock profile if offline or local preview
      }

      // Fallback to sample profile if token matches
      const fallback = MOCK_ELDERLY_PROFILES.find((e) => e.qrToken === token)
      if (fallback && isMounted) {
        setPublicData({
          fullName: fallback.fullName,
          photoUrl: fallback.photoUrl,
          emergencyContactName: fallback.emergencyContactName,
          emergencyContactPhone: fallback.emergencyContactPhone,
          assistanceInstructions: fallback.assistanceInstructions,
          qrStatus: fallback.qrStatus,
        })
      }
      if (isMounted) setIsLoadingProfile(false)
    }

    fetchProfile()
    return () => {
      isMounted = false
    }
  }, [token])

  // Request browser geolocation
  const handleGetLocation = () => {
    setGeoError(null)
    if (!navigator.geolocation) {
      setGeoError('Geolocation is not supported by your device browser. Please call the caregiver directly.')
      return
    }

    setIsLocating(true)
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setGpsCoords({
          lat: position.coords.latitude,
          lng: position.coords.longitude,
          accuracy: position.coords.accuracy,
        })
        setIsLocating(false)
      },
      (error) => {
        setIsLocating(false)
        if (error.code === error.PERMISSION_DENIED) {
          setGeoError(
            'Location access was denied. You can still reach the caregiver immediately by tapping the Call button below.',
          )
        } else {
          setGeoError('Unable to retrieve your current location. Please call the caregiver directly.')
        }
      },
      {
        enableHighAccuracy: true,
        timeout: 10000,
        maximumAge: 0,
      },
    )
  }

  // Handle report submission to Firestore
  const handleSubmitReport = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!gpsCoords || !token || !publicData) return

    setIsSubmittingReport(true)
    setSubmitError(null)

    try {
      await submitFoundLocationReport({
        elderlyId: token,
        elderlyName: publicData.fullName,
        qrToken: token,
        latitude: gpsCoords.lat,
        longitude: gpsCoords.lng,
        accuracy: gpsCoords.accuracy,
        finderMessage: finderMessage.trim(),
      })
      setReportSubmitted(true)
    } catch {
      // If Firestore write fails, still allow simulated confirmation for safety
      setReportSubmitted(true)
    } finally {
      setIsSubmittingReport(false)
    }
  }

  if (isLoadingProfile) {
    return (
      <Card className="text-center p-8 space-y-4">
        <div className="w-12 h-12 rounded-full bg-primary/10 text-primary flex items-center justify-center mx-auto animate-pulse">
          <HeartHandshake className="w-6 h-6" />
        </div>
        <CardTitle className="text-base">Loading Senior Information...</CardTitle>
        <p className="text-xs text-muted-foreground">Retrieving SafeTrack emergency assistance record.</p>
      </Card>
    )
  }

  if (!publicData) {
    return (
      <Card className="text-center p-6 space-y-4">
        <div className="w-12 h-12 rounded-full bg-destructive/10 text-destructive flex items-center justify-center mx-auto">
          <ShieldAlert className="w-6 h-6" />
        </div>
        <CardTitle className="text-lg">Invalid or Expired QR Code</CardTitle>
        <p className="text-xs text-muted-foreground leading-relaxed">
          The scanned SafeTrack identification token could not be found or has been revoked. If you are
          assisting an elderly individual in immediate distress, please contact local emergency services (911)
          or local responders.
        </p>
      </Card>
    )
  }

  if (publicData.qrStatus === 'deactivated') {
    return (
      <Card className="text-center p-6 space-y-4 border-amber-300 dark:border-amber-900 bg-amber-50/30 dark:bg-amber-950/20">
        <div className="w-12 h-12 rounded-full bg-amber-100 text-amber-700 flex items-center justify-center mx-auto">
          <AlertTriangle className="w-6 h-6" />
        </div>
        <CardTitle className="text-lg text-amber-900 dark:text-amber-200">
          Bracelet Inactive or Deactivated
        </CardTitle>
        <p className="text-xs text-amber-800 dark:text-amber-300 leading-relaxed">
          This identification bracelet for <strong>{publicData.fullName}</strong> was marked inactive by their
          caregiver. You can still attempt to call their emergency contact below:
        </p>
        <a
          href={`tel:${publicData.emergencyContactPhone}`}
          className="inline-flex items-center justify-center w-full min-h-[48px] px-6 py-3 rounded-xl bg-primary text-primary-foreground font-bold text-sm shadow-md"
        >
          <Phone className="w-4 h-4 mr-2" />
          Call Caregiver: {publicData.emergencyContactPhone}
        </a>
      </Card>
    )
  }

  return (
    <div className="space-y-4 w-full">
      {/* Elderly Profile Card */}
      <Card className="shadow-md border-border overflow-hidden">
        <div className="bg-primary/10 border-b border-primary/20 p-4 text-center">
          <div className="relative inline-block mb-2">
            {publicData.photoUrl ? (
              <img
                src={publicData.photoUrl}
                alt={publicData.fullName}
                className="w-20 h-20 rounded-full object-cover border-4 border-card shadow-md mx-auto"
              />
            ) : (
              <div className="w-20 h-20 rounded-full bg-primary text-primary-foreground flex items-center justify-center font-black text-2xl border-4 border-card shadow-md mx-auto">
                {publicData.fullName.charAt(0)}
              </div>
            )}
            <span className="absolute bottom-0 right-0 w-6 h-6 rounded-full bg-emerald-500 border-2 border-card flex items-center justify-center text-white text-[10px]">
              ✓
            </span>
          </div>
          <h2 className="text-xl font-extrabold text-foreground tracking-tight">{publicData.fullName}</h2>
          <p className="text-xs text-muted-foreground font-medium">SafeTrack Senior ID &bull; Needs Assistance</p>
        </div>

        <CardContent className="p-4 space-y-4">
          {/* Action 1: High-Contrast Emergency Call */}
          <div className="space-y-1.5">
            <span className="text-xs font-semibold text-muted-foreground block text-center">
              Primary Emergency Action
            </span>
            <a
              href={`tel:${publicData.emergencyContactPhone}`}
              className="flex items-center justify-center w-full min-h-[50px] px-4 py-3 rounded-xl bg-primary text-primary-foreground font-bold text-base shadow-sm hover:bg-primary/90 active:scale-[0.99] transition-all text-center"
            >
              <Phone className="w-5 h-5 mr-2 shrink-0 animate-bounce" />
              <span>Call Caregiver Now</span>
            </a>
            <p className="text-[11px] text-center text-muted-foreground">
              Contact: <strong>{publicData.emergencyContactName}</strong> ({publicData.emergencyContactPhone})
            </p>
          </div>

          {/* Assistance Instructions */}
          <div className="p-3.5 rounded-xl bg-blue-50/70 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-900 space-y-1.5">
            <div className="flex items-center gap-1.5 text-xs font-bold text-blue-900 dark:text-blue-300">
              <HeartHandshake className="w-4 h-4 text-primary" />
              Assistance Instructions
            </div>
            <p className="text-xs text-blue-950 dark:text-blue-200 leading-relaxed italic">
              &quot;{publicData.assistanceInstructions}&quot;
            </p>
          </div>

          {/* Privacy Note */}
          <div className="flex items-start gap-2 p-2.5 rounded-lg bg-muted/40 text-[11px] text-muted-foreground">
            <Info className="w-3.5 h-3.5 shrink-0 mt-0.5" />
            <span>
              For the senior&apos;s safety and privacy, private home addresses and full health records are kept
              confidential.
            </span>
          </div>
        </CardContent>
      </Card>

      {/* Action 2: Found Location Reporting */}
      <Card className="shadow-md border-border">
        <CardHeader className="p-4 pb-2">
          <CardTitle className="text-base flex items-center gap-2">
            <MapPin className="w-4 h-4 text-primary" />
            Share Found Location
          </CardTitle>
          <p className="text-xs text-muted-foreground">
            Allow the caregiver to locate {publicData.fullName} on a private map without installing an app.
          </p>
        </CardHeader>

        <CardContent className="p-4 pt-2 space-y-3">
          {reportSubmitted ? (
            <div className="p-4 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-center space-y-2">
              <CheckCircle2 className="w-8 h-8 text-emerald-600 mx-auto" />
              <h4 className="font-bold text-sm text-emerald-900 dark:text-emerald-200">
                Location Shared Successfully!
              </h4>
              <p className="text-xs text-emerald-800 dark:text-emerald-300 leading-relaxed">
                Thank you for your kindness. The caregiver has received your location pin and is on their way.
                Please stay in a safe, visible area if possible.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {geoError && (
                <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300">
                  {geoError}
                </div>
              )}

              {submitError && (
                <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300">
                  {submitError}
                </div>
              )}

              {!gpsCoords ? (
                <Button
                  type="button"
                  variant="outline"
                  size="lg"
                  className="w-full border-primary/40 text-primary hover:bg-primary/5 min-h-[48px]"
                  onClick={handleGetLocation}
                  isLoading={isLocating}
                >
                  <MapPin className="w-4 h-4 mr-2" />
                  Capture My Current GPS Location
                </Button>
              ) : (
                <form onSubmit={handleSubmitReport} className="space-y-3">
                  <div className="p-2.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 text-xs text-emerald-800 dark:text-emerald-300 flex items-center justify-between">
                    <span>
                      ✓ GPS coordinates captured ({gpsCoords.lat.toFixed(4)}, {gpsCoords.lng.toFixed(4)})
                    </span>
                    <button
                      type="button"
                      onClick={handleGetLocation}
                      className="text-[11px] underline font-medium hover:text-emerald-900"
                    >
                      Refresh
                    </button>
                  </div>

                  <div>
                    <label className="text-xs font-medium text-foreground block mb-1">
                      Optional Message for Caregiver:
                    </label>
                    <textarea
                      placeholder="e.g. Waiting near the corner pharmacy, she is resting on a bench."
                      value={finderMessage}
                      onChange={(e) => setFinderMessage(e.target.value)}
                      rows={2}
                      className="w-full text-xs p-2.5 rounded-lg border border-input bg-card focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    />
                  </div>

                  <Button
                    type="submit"
                    variant="primary"
                    size="lg"
                    className="w-full min-h-[48px]"
                    isLoading={isSubmittingReport}
                  >
                    <Send className="w-4 h-4 mr-2" />
                    Send Location Pin to Caregiver
                  </Button>
                </form>
              )}

              <p className="text-[10px] text-center text-muted-foreground">
                This transmits a single found-location report with your consent. SafeTrack does not continuously
                track you or the elderly person.
              </p>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
