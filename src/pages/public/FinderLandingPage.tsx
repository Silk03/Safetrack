import React, { useState, useEffect, useRef, useMemo } from 'react'
import { useParams, useSearchParams } from 'react-router-dom'
import {
  Phone,
  MapPin,
  ShieldAlert,
  Send,
  AlertTriangle,
  Info,
  CheckCircle2,
  HeartHandshake,
  Compass,
  ExternalLink,
  Siren,
  Copy,
  Check,
  ShieldCheck,
  RefreshCw,
} from 'lucide-react'
import { Button } from '../../components/ui/Button'
import { Card, CardHeader, CardTitle, CardContent } from '../../components/ui/Card'
import { PinPickerMap } from '../../components/map/PinPickerMap'
import { useGeolocation } from '../../hooks/useGeolocation'
import {
  getPublicElderlyByToken,
  decodePublicElderlyPayload,
  getLocalQrStatus,
  fetchDevQrStatus,
  resolveEffectivePublicView,
} from '../../services/qr/qrService'
import { getLocalElderlyRecords } from '../../services/elderly/elderlyService'
import { submitFoundLocationReport } from '../../services/reports/reportService'
import { MOCK_ELDERLY_PROFILES } from '../../utils/mockData'
import { copyTextToClipboard } from '../../utils/clipboard'
import type { PublicElderlyView } from '../../types'

export function FinderLandingPage() {
  const { token } = useParams<{ token: string }>()
  const [searchParams] = useSearchParams()

  const encodedParam = searchParams.get('d')
  const initialDecoded = useMemo(
    () => (encodedParam ? decodePublicElderlyPayload(encodedParam) : null),
    [encodedParam],
  )

  const [publicData, setPublicData] = useState<PublicElderlyView | null>(() => {
    if (!initialDecoded) return null
    if (!token) return initialDecoded
    return resolveEffectivePublicView({
      localOverride: getLocalQrStatus(token),
      localRecord: getLocalElderlyRecords().find((e) => e.qrToken === token),
      mockRecord: MOCK_ELDERLY_PROFILES.find((e) => e.qrToken === token),
      initialDecoded,
    })
  })
  const [isLoadingProfile, setIsLoadingProfile] = useState<boolean>(!initialDecoded)

  // Geolocation state via accurate multi-stage hook
  const {
    coords: gpsCoords,
    isLocating,
    isRefining,
    error: geoError,
    notice: geoNotice,
    captureLocation: handleGetLocation,
    setManualLocation,
    seedManualPinFromRegion,
  } = useGeolocation()

  const [isSubmittingReport, setIsSubmittingReport] = useState(false)
  const [finderMessage, setFinderMessage] = useState('')
  const [reportSubmitted, setReportSubmitted] = useState(false)
  const [submitError, setSubmitError] = useState<string | null>(null)
  const [copiedCoords, setCopiedCoords] = useState(false)
  const hasAutoRequestedLocation = useRef(false)

  // Fetch live public profile from Firestore & dev status sync with strict timeout & local fallback
  useEffect(() => {
    let isMounted = true

    const fetchProfile = async () => {
      if (!token) {
        setIsLoadingProfile(false)
        return
      }

      if (!initialDecoded) {
        setIsLoadingProfile(true)
      }

      const localOverride = getLocalQrStatus(token)
      const localRecord = getLocalElderlyRecords().find((e) => e.qrToken === token)
      const mockRecord = MOCK_ELDERLY_PROFILES.find((e) => e.qrToken === token)

      const devStatusPromise = fetchDevQrStatus(token).then((devStatus) => {
        if (devStatus && isMounted && initialDecoded) {
          setPublicData(
            resolveEffectivePublicView({
              devStatus,
              localOverride,
              localRecord,
              mockRecord,
              initialDecoded,
            }),
          )
        }
        return devStatus
      })

      let didFinish = false
      const liveDocPromise = new Promise<PublicElderlyView | null>((resolve) => {
        const timer = setTimeout(() => {
          if (!didFinish) resolve(null)
        }, 6000)

        getPublicElderlyByToken(token)
          .then((docData) => {
            clearTimeout(timer)
            if (!didFinish) {
              didFinish = true
              resolve(docData)
              return
            }
            // Late resolution on very slow mobile network: update view if status changed
            if (isMounted && docData) {
              setPublicData(
                resolveEffectivePublicView({
                  liveDoc: docData,
                  localOverride,
                  localRecord,
                  mockRecord,
                  initialDecoded,
                }),
              )
            }
          })
          .catch(() => {
            clearTimeout(timer)
            if (!didFinish) {
              didFinish = true
              resolve(null)
            }
          })
      })

      const [devStatus, liveDoc] = await Promise.all([devStatusPromise, liveDocPromise])

      if (!isMounted) return

      const resolved = resolveEffectivePublicView({
        liveDoc,
        devStatus,
        localOverride,
        localRecord,
        mockRecord,
        initialDecoded,
      })

      setPublicData(resolved)
      setIsLoadingProfile(false)
    }

    fetchProfile()
    return () => {
      isMounted = false
    }
  }, [token, initialDecoded])

  const isActiveProfile = publicData?.qrStatus === 'active'
  const isUnconfirmedApprox = gpsCoords?.source === 'ip-approx'

  // Automatically ask for location permission when senior assistance profile is active
  useEffect(() => {
    if (!isActiveProfile || hasAutoRequestedLocation.current) return

    hasAutoRequestedLocation.current = true
    handleGetLocation()

    return () => {
      // Reset on StrictMode unmount/remount or profile deactivation so auto-GPS can run cleanly
      hasAutoRequestedLocation.current = false
    }
  }, [isActiveProfile, handleGetLocation])

  // Handle report submission to Firestore
  const submitReport = async () => {
    if (!gpsCoords || !token || !publicData || gpsCoords.source === 'ip-approx') return

    setIsSubmittingReport(true)
    setSubmitError(null)

    try {
      await submitFoundLocationReport({
        caregiverId: publicData.caregiverId,
        elderlyId: token,
        elderlyName: publicData.fullName,
        qrToken: token,
        latitude: gpsCoords.lat,
        longitude: gpsCoords.lng,
        accuracy: gpsCoords.accuracy,
        finderMessage: finderMessage.trim(),
      })
      setReportSubmitted(true)
    } catch (err) {
      setSubmitError(
        err instanceof Error
          ? err.message
          : 'Unable to send your location pin right now. Please tap Retry or call the caregiver directly.',
      )
    } finally {
      setIsSubmittingReport(false)
    }
  }

  const handleSubmitReport = async (e: React.FormEvent) => {
    e.preventDefault()
    await submitReport()
  }

  // Copy coordinates helper for telephone description (works on HTTP & HTTPS)
  const handleCopyCoords = async () => {
    if (!gpsCoords) return
    const text = `${gpsCoords.lat.toFixed(6)}, ${gpsCoords.lng.toFixed(6)}`
    const ok = await copyTextToClipboard(text)
    if (ok) {
      setCopiedCoords(true)
      setTimeout(() => setCopiedCoords(false), 2500)
    }
  }

  // Loading Screen
  if (isLoadingProfile) {
    return (
      <Card className="text-center p-8 space-y-4 shadow-md border-border">
        <div className="w-14 h-14 rounded-full bg-primary/10 text-primary flex items-center justify-center mx-auto animate-pulse">
          <HeartHandshake className="w-7 h-7" />
        </div>
        <CardTitle className="text-base font-bold">Connecting to SafeTrack...</CardTitle>
        <p className="text-xs text-muted-foreground">
          Retrieving senior assistance profile and emergency contacts.
        </p>
      </Card>
    )
  }

  // Invalid Token Screen
  if (!publicData) {
    return (
      <Card className="text-center p-6 space-y-4 shadow-md border-border">
        <div className="w-14 h-14 rounded-full bg-destructive/10 text-destructive flex items-center justify-center mx-auto">
          <ShieldAlert className="w-7 h-7" />
        </div>
        <div className="space-y-1">
          <CardTitle className="text-lg font-bold">Invalid or Expired QR Code</CardTitle>
          <p className="text-xs text-muted-foreground leading-relaxed">
            This SafeTrack identification token could not be verified or was previously revoked.
          </p>
        </div>

        <div className="rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900 p-3.5 text-xs text-amber-800 dark:text-amber-300 text-left space-y-2">
          <div className="flex items-center gap-1.5 font-bold">
            <Siren className="w-4 h-4 text-amber-600 shrink-0" />
            <span>Assisting Someone in Distress?</span>
          </div>
          <p className="leading-relaxed">
            If you are with an elderly person who is lost, injured, or disoriented, please dial your local
            emergency hotline for immediate aid:
          </p>
          <a
            href="tel:911"
            className="flex items-center justify-center w-full min-h-[44px] rounded-lg bg-destructive text-destructive-foreground font-bold text-xs"
          >
            <Phone className="w-3.5 h-3.5 mr-1.5" /> Call Emergency Services (911)
          </a>
        </div>
      </Card>
    )
  }

  // Deactivated Token Screen
  if (publicData.qrStatus === 'deactivated') {
    return (
      <Card className="text-center p-6 space-y-4 border-amber-300 dark:border-amber-900 bg-amber-50/40 dark:bg-amber-950/20 shadow-md">
        <div className="w-14 h-14 rounded-full bg-amber-100 dark:bg-amber-900/50 text-amber-700 dark:text-amber-300 flex items-center justify-center mx-auto">
          <AlertTriangle className="w-7 h-7" />
        </div>
        <div className="space-y-1">
          <CardTitle className="text-lg font-bold text-amber-900 dark:text-amber-200">
            Bracelet Deactivated
          </CardTitle>
          <p className="text-xs text-amber-800 dark:text-amber-300 leading-relaxed">
            This bracelet token for <strong>{publicData.fullName}</strong> was marked inactive or replaced by
            their caregiver.
          </p>
        </div>

        <div className="pt-2 space-y-2">
          <p className="text-xs text-muted-foreground font-medium">
            You can still contact their designated caregiver directly:
          </p>
          <a
            href={`tel:${publicData.emergencyContactPhone}`}
            className="flex items-center justify-center w-full min-h-[50px] px-6 py-3 rounded-xl bg-primary text-primary-foreground font-bold text-sm shadow-md hover:bg-primary/90 transition-all"
          >
            <Phone className="w-4 h-4 mr-2" />
            Call Caregiver: {publicData.emergencyContactPhone}
          </a>
        </div>
      </Card>
    )
  }

  // Active Senior Assistance View
  const osmMapUrl = gpsCoords
    ? `https://www.openstreetmap.org/?mlat=${gpsCoords.lat}&mlon=${gpsCoords.lng}#map=17/${gpsCoords.lat}/${gpsCoords.lng}`
    : '#'

  return (
    <div className="space-y-4 w-full">
      {/* Kindness Banner */}
      <div className="p-3 rounded-xl bg-primary/10 border border-primary/20 text-xs text-primary flex items-center gap-2">
        <HeartHandshake className="w-4 h-4 shrink-0" />
        <span className="font-semibold">
          Thank you for assisting this senior. Your quick action keeps them safe.
        </span>
      </div>

      {/* Auto-location prompt banner */}
      {isLocating && !gpsCoords && (
        <div className="p-3.5 rounded-xl bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-900 text-xs text-blue-900 dark:text-blue-200 flex items-center gap-2.5 animate-pulse">
          <Compass className="w-4 h-4 text-primary shrink-0 animate-spin" />
          <span>
            <strong>Location Access Requested:</strong> Please tap <strong>&ldquo;Allow&rdquo;</strong> on your browser prompt so the caregiver can see your location on the map.
          </span>
        </div>
      )}

      {/* Senior Profile Card */}
      <Card className="shadow-md border-border overflow-hidden">
        <div className="bg-gradient-to-b from-primary/15 to-transparent border-b border-border/80 p-5 text-center">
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
            <span
              className="absolute bottom-0 right-0 w-6 h-6 rounded-full bg-emerald-500 border-2 border-card flex items-center justify-center text-white text-[10px] shadow-xs"
              title="Verified SafeTrack Senior"
            >
              <Check className="w-3.5 h-3.5" />
            </span>
          </div>

          <h1 className="text-xl font-black text-foreground tracking-tight">{publicData.fullName}</h1>
          <div className="flex items-center justify-center gap-1.5 text-xs text-muted-foreground font-medium mt-0.5">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
            <span>SafeTrack Emergency ID &bull; Needs Assistance</span>
          </div>
        </div>

        <CardContent className="p-4 sm:p-5 space-y-4">
          {/* STEP 1: Urgent Primary Call Action */}
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs font-bold text-foreground">
              <span className="flex items-center gap-1 text-primary">
                <span className="w-5 h-5 rounded-full bg-primary text-primary-foreground flex items-center justify-center text-[10px]">
                  1
                </span>
                Immediate Step
              </span>
              <span className="text-muted-foreground text-[11px]">One-Tap Direct Dial</span>
            </div>

            <a
              href={`tel:${publicData.emergencyContactPhone}`}
              className="flex items-center justify-center w-full min-h-[52px] px-4 py-3 rounded-xl bg-primary text-primary-foreground font-extrabold text-base shadow-sm hover:bg-primary/90 active:scale-[0.99] transition-all text-center"
            >
              <Phone className="w-5 h-5 mr-2 shrink-0 animate-bounce" />
              <span>Call Caregiver Now</span>
            </a>

            <div className="rounded-lg bg-muted/40 p-2 text-center text-xs space-y-0.5 border border-border/60">
              <span className="text-muted-foreground text-[11px] block">Emergency Caregiver:</span>
              <span className="font-bold text-foreground">
                {publicData.emergencyContactName} &bull;{' '}
                <span className="font-mono text-primary">{publicData.emergencyContactPhone}</span>
              </span>
            </div>
          </div>

          {/* Assistance Instructions */}
          <div className="p-3.5 rounded-xl bg-blue-50/80 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-900 space-y-1.5">
            <div className="flex items-center gap-1.5 text-xs font-bold text-blue-900 dark:text-blue-300">
              <HeartHandshake className="w-4 h-4 text-primary" />
              <span>How You Can Help {publicData.fullName.split(' ')[0]}</span>
            </div>
            <p className="text-xs text-blue-950 dark:text-blue-200 leading-relaxed italic">
              &quot;{publicData.assistanceInstructions}&quot;
            </p>
          </div>

          {/* Confidentiality notice */}
          <div className="flex items-start gap-2 p-2.5 rounded-lg bg-muted/30 text-[11px] text-muted-foreground border border-border/50">
            <Info className="w-3.5 h-3.5 shrink-0 mt-0.5 text-primary" />
            <span>
              For safety, confidential home addresses and medical records are not shown on public tags.
            </span>
          </div>
        </CardContent>
      </Card>

      {/* STEP 2: Found Location Reporting */}
      <Card className="shadow-md border-border">
        <CardHeader className="p-4 pb-2">
          <div className="flex items-center justify-between">
            <CardTitle className="text-base flex items-center gap-2">
              <span className="w-5 h-5 rounded-full bg-primary text-primary-foreground flex items-center justify-center text-[10px] font-bold">
                2
              </span>
              <MapPin className="w-4 h-4 text-primary" />
              Share Found Location
            </CardTitle>
            <span className="text-[10px] px-2 py-0.5 rounded-full bg-primary/10 text-primary font-semibold">
              No App Required
            </span>
          </div>
          <p className="text-xs text-muted-foreground mt-1">
            Transmits a location pin so the caregiver can find {publicData.fullName} directly on a map.
          </p>
        </CardHeader>

        <CardContent className="p-4 pt-2 space-y-3">
          {reportSubmitted ? (
            <div className="p-4 sm:p-5 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-center space-y-2.5">
              <div className="w-12 h-12 rounded-full bg-emerald-100 dark:bg-emerald-900/60 text-emerald-600 dark:text-emerald-400 flex items-center justify-center mx-auto">
                <CheckCircle2 className="w-7 h-7" />
              </div>
              <h3 className="font-extrabold text-base text-emerald-900 dark:text-emerald-200">
                Location Shared with Caregiver!
              </h3>
              <p className="text-xs text-emerald-800 dark:text-emerald-300 leading-relaxed max-w-xs mx-auto">
                The caregiver has been alerted with your location pin. Please stay in a comfortable, visible
                area with {publicData.fullName.split(' ')[0]} until they arrive.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {geoError && (
                <div className="p-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900 text-xs text-amber-900 dark:text-amber-200 space-y-2">
                  <div className="font-bold flex items-center gap-1.5 text-amber-800 dark:text-amber-300">
                    <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                    <span>Location Notice</span>
                  </div>
                  <p className="leading-relaxed">{geoError}</p>
                  <div className="pt-1 flex flex-wrap items-center gap-2">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={handleGetLocation}
                      className="text-xs min-h-[44px]"
                    >
                      <RefreshCw className="w-3.5 h-3.5 mr-1.5" /> Retry GPS
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="primary"
                      onClick={seedManualPinFromRegion}
                      className="text-xs min-h-[44px]"
                    >
                      <MapPin className="w-3.5 h-3.5 mr-1.5" /> Pin Location Manually on Map
                    </Button>
                    <a
                      href={`tel:${publicData.emergencyContactPhone}`}
                      className="inline-flex items-center min-h-[44px] text-xs font-bold text-primary hover:underline ml-auto"
                    >
                      <Phone className="w-3.5 h-3.5 mr-1" /> Call Caregiver Directly
                    </a>
                  </div>
                </div>
              )}

              {submitError && (
                <div
                  role="alert"
                  className="p-3.5 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-xs text-red-800 dark:text-red-200 space-y-2.5"
                >
                  <div className="font-bold flex items-center gap-1.5 text-red-700 dark:text-red-300">
                    <AlertTriangle className="w-4 h-4 shrink-0" />
                    <span>Location Pin Not Sent Yet</span>
                  </div>
                  <p className="leading-relaxed">{submitError}</p>
                  <div className="flex flex-wrap items-center gap-2">
                    {gpsCoords && gpsCoords.source !== 'ip-approx' && (
                      <Button
                        type="button"
                        size="sm"
                        variant="destructive"
                        onClick={() => void submitReport()}
                        isLoading={isSubmittingReport}
                        className="text-xs min-h-[44px]"
                      >
                        <RefreshCw className="w-3.5 h-3.5 mr-1.5" /> Retry Sending Pin
                      </Button>
                    )}
                    <a
                      href={`tel:${publicData.emergencyContactPhone}`}
                      className="inline-flex items-center min-h-[44px] px-3 rounded-lg border border-red-300 dark:border-red-800 bg-card text-xs font-bold text-primary hover:underline"
                    >
                      <Phone className="w-3.5 h-3.5 mr-1.5" /> Call Caregiver Directly
                    </a>
                  </div>
                </div>
              )}

              {geoNotice && (
                <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900 text-xs text-amber-900 dark:text-amber-200 flex items-center gap-2">
                  <Compass className="w-4 h-4 text-amber-600 shrink-0" />
                  <span>{geoNotice}</span>
                </div>
              )}

              {!gpsCoords ? (
                <div className="space-y-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="lg"
                    className="w-full border-primary/40 text-primary hover:bg-primary/5 min-h-[50px] font-bold text-xs sm:text-sm"
                    onClick={handleGetLocation}
                    isLoading={isLocating}
                  >
                    <Compass className="w-4 h-4 mr-2" />
                    Capture My Current GPS Location
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="w-full min-h-[44px] text-xs font-semibold text-muted-foreground hover:text-foreground"
                    onClick={seedManualPinFromRegion}
                  >
                    <MapPin className="w-3.5 h-3.5 mr-1.5" />
                    Or Pin Your Exact Spot Manually on Map
                  </Button>
                  <p className="text-[10px] text-center text-muted-foreground">
                    Your smartphone browser will ask for location permission.
                  </p>
                </div>
              ) : (
                <form onSubmit={handleSubmitReport} className="space-y-3">
                  {/* Captured Coordinates Summary */}
                  <div
                    className={`p-3 rounded-xl border text-xs space-y-2 ${
                      gpsCoords.source === 'ip-approx' || gpsCoords.source === 'wifi'
                        ? 'bg-amber-50/80 dark:bg-amber-950/30 border-amber-200 dark:border-amber-800'
                        : 'bg-emerald-50/80 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800'
                    }`}
                  >
                    <div
                      className={`flex items-center justify-between font-bold ${
                        gpsCoords.source === 'ip-approx' || gpsCoords.source === 'wifi'
                          ? 'text-amber-900 dark:text-amber-200'
                          : 'text-emerald-900 dark:text-emerald-200'
                      }`}
                    >
                      <span className="flex items-center gap-1.5">
                        {isRefining ? (
                          <RefreshCw className="w-3.5 h-3.5 text-primary animate-spin shrink-0" />
                        ) : gpsCoords.source === 'ip-approx' || gpsCoords.source === 'wifi' ? (
                          <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                        ) : (
                          <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                        )}
                        <span>
                          {gpsCoords.source === 'manual'
                            ? 'Exact Spot Pinned on Map'
                            : gpsCoords.source === 'ip-approx'
                              ? 'Approximate Area — Drag Pin to Exact Spot'
                              : gpsCoords.source === 'wifi'
                                ? 'Coarse Network Location (Refining...)'
                                : isRefining
                                  ? 'GPS Location Acquired (Refining...)'
                                  : 'GPS Location Acquired'}
                        </span>
                      </span>
                      <button
                        type="button"
                        onClick={handleGetLocation}
                        className="text-[11px] text-primary hover:underline flex items-center gap-1 min-h-[44px] px-2 cursor-pointer"
                        title="Re-read GPS coordinates"
                        aria-label="Capture My Current GPS Location"
                      >
                        <RefreshCw className="w-3 h-3" /> Refresh GPS
                      </button>
                    </div>

                    <div className="flex items-center justify-between text-[11px] text-foreground font-mono bg-card/90 p-2 rounded-lg border border-border">
                      <span>
                        {gpsCoords.lat.toFixed(5)}, {gpsCoords.lng.toFixed(5)}
                        {gpsCoords.accuracy !== undefined && gpsCoords.accuracy > 0
                          ? ` (±${Math.round(gpsCoords.accuracy)}m)`
                          : ''}
                      </span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={handleCopyCoords}
                          className="hover:text-foreground text-[10px] inline-flex items-center gap-1 min-h-[32px] px-1 cursor-pointer"
                          title="Copy coordinates"
                        >
                          {copiedCoords ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
                          {copiedCoords ? 'Copied' : 'Copy'}
                        </button>
                        <a
                          href={osmMapUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="hover:underline text-[10px] inline-flex items-center gap-1 text-primary"
                        >
                          <ExternalLink className="w-3 h-3" /> Map
                        </a>
                      </div>
                    </div>

                    {/* Interactive Map Verification & Pin Adjustment */}
                    <PinPickerMap
                      latitude={gpsCoords.lat}
                      longitude={gpsCoords.lng}
                      accuracy={gpsCoords.accuracy}
                      onPinChange={setManualLocation}
                    />
                  </div>

                  {/* Optional message input */}
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label htmlFor="finder-message-input" className="text-xs font-semibold text-foreground">
                        Optional Note for Caregiver:
                      </label>
                      <span className="text-[10px] text-muted-foreground font-mono">
                        {finderMessage.length}/1000
                      </span>
                    </div>
                    <textarea
                      id="finder-message-input"
                      placeholder="e.g. Waiting near the corner grocery store bench, senior is safe."
                      value={finderMessage}
                      onChange={(e) => setFinderMessage(e.target.value)}
                      maxLength={1000}
                      rows={2}
                      className="w-full text-xs p-3 rounded-xl border border-input bg-card focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring transition-all"
                    />
                  </div>

                  {/* Guard against submitting unadjusted IP-city estimate */}
                  {isUnconfirmedApprox && (
                    <div
                      role="alert"
                      className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800 text-xs text-amber-900 dark:text-amber-200 font-medium leading-relaxed"
                    >
                      Showing approximate IP city only (not your real spot). Search your town/street above or tap/drag the red pin to your exact location before sending.
                    </div>
                  )}

                  {/* Send report button */}
                  <Button
                    type="submit"
                    variant="primary"
                    size="lg"
                    className="w-full min-h-[50px] font-bold"
                    disabled={isUnconfirmedApprox}
                    isLoading={isSubmittingReport}
                  >
                    <Send className="w-4 h-4 mr-2" />
                    {isUnconfirmedApprox
                      ? 'Pin Exact Spot on Map First'
                      : 'Send Location Pin to Caregiver'}
                  </Button>
                </form>
              )}

              <p className="text-[10px] text-center text-muted-foreground leading-relaxed">
                This transmits a single found-location report with your explicit consent. SafeTrack does not
                continuously track you or the senior.
              </p>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Emergency Hotline Fallback */}
      <div className="text-center pt-2 pb-4">
        <a
          href="tel:911"
          className="inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-destructive transition-colors"
        >
          <Siren className="w-3.5 h-3.5 text-destructive" />
          <span>If in medical danger, dial <strong>Emergency Services (911)</strong></span>
        </a>
      </div>
    </div>
  )
}
