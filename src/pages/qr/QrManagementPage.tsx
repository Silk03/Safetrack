import { useState, useEffect, useRef } from 'react'
import { Link } from 'react-router-dom'
import { QRCodeSVG } from 'qrcode.react'
import {
  QrCode,
  Download,
  Printer,
  RefreshCw,
  Power,
  ExternalLink,
  Phone,
  CheckCircle,
  Database,
} from 'lucide-react'
import { Button } from '../../components/ui/Button'
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '../../components/ui/Card'
import { Badge } from '../../components/ui/Badge'
import { Modal } from '../../components/ui/Modal'
import { EmptyState } from '../../components/ui/EmptyState'
import {
  subscribeToElderlyList,
  updateQrStatusInFirestore,
  replaceQrTokenInFirestore,
} from '../../services/elderly/elderlyService'
import { generateSecureQrToken } from '../../services/qr/qrService'
import type { ElderlyProfile } from '../../types'

export function QrManagementPage() {
  const [profiles, setProfiles] = useState<ElderlyProfile[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [selectedForPrint, setSelectedForPrint] = useState<ElderlyProfile | null>(null)
  const [feedbackMsg, setFeedbackMsg] = useState('')
  const printAreaRef = useRef<HTMLDivElement>(null)

  // Subscribe to live Firestore collection
  useEffect(() => {
    setIsLoading(true)
    const unsubscribe = subscribeToElderlyList((liveProfiles) => {
      setProfiles(liveProfiles)
      setIsLoading(false)
    })
    return () => unsubscribe()
  }, [])

  // Toggle QR Status (Active / Deactivated) in Cloud Firestore
  const handleToggleStatus = async (profile: ElderlyProfile) => {
    const nextStatus = profile.qrStatus === 'active' ? 'deactivated' : 'active'
    try {
      await updateQrStatusInFirestore(profile.id, profile.qrToken, nextStatus)
      setFeedbackMsg(
        `QR Code for ${profile.fullName} is now ${nextStatus.toUpperCase()} in Firestore.`,
      )
      setTimeout(() => setFeedbackMsg(''), 4500)
    } catch {
      setFeedbackMsg(`Failed to update QR status. Please check connection.`)
    }
  }

  // Generate Replacement QR Token in Cloud Firestore
  const handleGenerateReplacement = async (profile: ElderlyProfile) => {
    const newToken = generateSecureQrToken()
    try {
      await replaceQrTokenInFirestore(profile.id, profile.qrToken, newToken, profile)
      setFeedbackMsg(`Generated new QR token for ${profile.fullName}. Previous QR code was revoked.`)
      setTimeout(() => setFeedbackMsg(''), 4500)
    } catch {
      setFeedbackMsg('Failed to revoke and replace QR token.')
    }
  }

  // Trigger Print
  const handlePrint = () => {
    window.print()
  }

  // Download SVG utility
  const handleDownloadQR = (profile: ElderlyProfile) => {
    const svgEl = document.getElementById(`qr-svg-${profile.id}`)
    if (!svgEl) return
    const svgData = new XMLSerializer().serializeToString(svgEl)
    const svgBlob = new Blob([svgData], { type: 'image/svg+xml;charset=utf-8' })
    const svgUrl = URL.createObjectURL(svgBlob)
    const downloadLink = document.createElement('a')
    downloadLink.href = svgUrl
    downloadLink.download = `SafeTrack-QR-${profile.fullName.replace(/\s+/g, '_')}.svg`
    document.body.appendChild(downloadLink)
    downloadLink.click()
    document.body.removeChild(downloadLink)
    URL.revokeObjectURL(svgUrl)
  }

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-2 border-b border-border">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground flex items-center gap-2">
            QR Bracelet Management
            <span className="text-xs px-2.5 py-0.5 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20 font-semibold inline-flex items-center gap-1">
              <Database className="w-3 h-3" /> Live Firestore
            </span>
          </h1>
          <p className="text-sm text-muted-foreground">
            Generate, print, download, or revoke emergency QR identification codes for elderly bracelets.
          </p>
        </div>
        <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-primary/10 border border-primary/20 text-xs font-semibold text-primary">
          <QrCode className="w-4 h-4" />
          <span>{profiles.filter((p) => p.qrStatus === 'active').length} Active Bracelets</span>
        </div>
      </div>

      {/* Action Notification Banner */}
      {feedbackMsg && (
        <div className="p-3.5 rounded-xl bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-900 flex items-center gap-2 text-xs font-semibold text-blue-800 dark:text-blue-300">
          <CheckCircle className="w-4 h-4 text-blue-600" />
          {feedbackMsg}
        </div>
      )}

      {/* QR Cards Grid */}
      {isLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {[1, 2].map((i) => (
            <div key={i} className="h-72 rounded-xl border border-border bg-card p-6 animate-pulse space-y-4">
              <div className="h-5 bg-muted rounded w-1/3" />
              <div className="h-40 bg-muted/50 rounded-xl" />
              <div className="h-8 bg-muted rounded" />
            </div>
          ))}
        </div>
      ) : profiles.length === 0 ? (
        <EmptyState
          icon={<QrCode className="w-6 h-6" />}
          title="No QR Bracelets Generated Yet"
          description="Register your first senior in the Elderly Registry to automatically generate an emergency QR code."
          actionLabel="Go to Elderly Registry"
          onAction={() => (window.location.href = '/elderly')}
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-2 gap-6">
          {profiles.map((profile) => {
            const publicUrl = `${window.location.origin}/s/${profile.qrToken}`
            const isActive = profile.qrStatus === 'active'

            return (
              <Card
                key={profile.id}
                className={`flex flex-col justify-between transition-all ${
                  isActive ? 'border-border' : 'border-slate-300 dark:border-slate-800 opacity-80 bg-muted/10'
                }`}
              >
                <CardHeader className="pb-3">
                  <div className="flex items-start justify-between">
                    <div>
                      <CardTitle className="text-base font-semibold">{profile.fullName}</CardTitle>
                      <CardDescription className="text-xs">
                        Contact: {profile.emergencyContactName} ({profile.emergencyContactPhone})
                      </CardDescription>
                    </div>
                    <Badge variant={profile.qrStatus} />
                  </div>
                </CardHeader>

                <CardContent className="space-y-4">
                  <div className="flex flex-col sm:flex-row items-center gap-4 bg-muted/30 p-4 rounded-xl border border-border">
                    {/* QR Code Graphic */}
                    <div className="p-2.5 bg-white rounded-xl shadow-xs border border-border flex items-center justify-center">
                      <QRCodeSVG
                        id={`qr-svg-${profile.id}`}
                        value={publicUrl}
                        size={130}
                        level="H"
                        includeMargin={false}
                      />
                    </div>

                    {/* QR Details & Token Info */}
                    <div className="space-y-2 text-xs w-full">
                      <div>
                        <span className="text-muted-foreground block font-medium">Public URL</span>
                        <a
                          href={publicUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-primary font-mono text-[11px] truncate block hover:underline"
                          title={publicUrl}
                        >
                          {publicUrl}
                        </a>
                      </div>

                      <div>
                        <span className="text-muted-foreground block font-medium">Token ID</span>
                        <span className="font-mono text-[10px] text-foreground bg-background px-2 py-0.5 rounded border border-border inline-block truncate max-w-[200px]">
                          {profile.qrToken}
                        </span>
                      </div>

                      <div className="pt-1 flex items-center gap-2">
                        <Link to={`/s/${profile.qrToken}`} target="_blank" rel="noopener noreferrer">
                          <Button size="sm" variant="outline" className="text-xs h-8">
                            <ExternalLink className="w-3 h-3 mr-1 text-primary" />
                            Test Scan Link
                          </Button>
                        </Link>
                      </div>
                    </div>
                  </div>

                  {/* Instructions preview */}
                  <div className="text-xs text-muted-foreground italic bg-muted/20 p-2.5 rounded-lg border border-border/50">
                    Finder Instructions: &quot;{profile.assistanceInstructions}&quot;
                  </div>
                </CardContent>

                {/* Action Buttons */}
                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border px-6 py-3 bg-muted/10 mt-auto">
                  <div className="flex items-center gap-2">
                    <Button
                      size="sm"
                      variant="outline"
                      className="text-xs"
                      onClick={() => handleDownloadQR(profile)}
                      title="Download SVG vector file"
                    >
                      <Download className="w-3.5 h-3.5 mr-1" />
                      Download SVG
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      className="text-xs"
                      onClick={() => setSelectedForPrint(profile)}
                      title="Print bracelet / wallet card"
                    >
                      <Printer className="w-3.5 h-3.5 mr-1" />
                      Print Card
                    </Button>
                  </div>

                  <div className="flex items-center gap-2">
                    <Button
                      size="sm"
                      variant="ghost"
                      className="text-xs text-muted-foreground hover:text-foreground"
                      onClick={() => handleGenerateReplacement(profile)}
                      title="Generate new replacement token if bracelet was lost"
                    >
                      <RefreshCw className="w-3.5 h-3.5 mr-1" />
                      Replace Token
                    </Button>

                    <Button
                      size="sm"
                      variant={isActive ? 'destructive' : 'secondary'}
                      className="text-xs"
                      onClick={() => handleToggleStatus(profile)}
                    >
                      <Power className="w-3.5 h-3.5 mr-1" />
                      {isActive ? 'Deactivate' : 'Activate'}
                    </Button>
                  </div>
                </div>
              </Card>
            )
          })}
        </div>
      )}

      {/* Printable ID Card Modal */}
      {selectedForPrint && (
        <Modal
          isOpen={Boolean(selectedForPrint)}
          onClose={() => setSelectedForPrint(null)}
          title={`Print Identification Card - ${selectedForPrint.fullName}`}
          description="Printable identification card suitable for wristbands, wallet cards, or bag tags."
          maxWidth="lg"
        >
          <div className="space-y-4">
            {/* Printable Card Area */}
            <div
              ref={printAreaRef}
              className="p-6 bg-white text-slate-900 rounded-2xl border-2 border-slate-900 shadow-md max-w-sm mx-auto space-y-4 font-sans"
            >
              {/* Header */}
              <div className="flex items-center justify-between border-b-2 border-slate-900 pb-3">
                <div>
                  <h3 className="font-extrabold text-lg tracking-tight uppercase text-blue-900">
                    SafeTrack Emergency ID
                  </h3>
                  <p className="text-[10px] text-slate-600 font-semibold tracking-wide">
                    ELDERLY ASSISTANCE PROGRAM
                  </p>
                </div>
                <div className="w-7 h-7 rounded-lg bg-blue-700 text-white flex items-center justify-center font-bold text-xs">
                  ST
                </div>
              </div>

              {/* QR Code and Info */}
              <div className="flex items-center justify-center gap-4 py-2">
                <div className="p-2 border border-slate-300 rounded-xl bg-white shadow-2xs">
                  <QRCodeSVG
                    value={`${window.location.origin}/s/${selectedForPrint.qrToken}`}
                    size={110}
                    level="H"
                  />
                </div>
                <div className="space-y-1">
                  <h4 className="font-black text-xl leading-tight text-slate-900">
                    {selectedForPrint.fullName}
                  </h4>
                  <p className="text-xs font-bold text-red-600 uppercase tracking-wide">
                    If found, please scan or call:
                  </p>
                  <p className="font-mono text-sm font-bold text-slate-900 flex items-center gap-1">
                    <Phone className="w-3.5 h-3.5 text-blue-700" />
                    {selectedForPrint.emergencyContactPhone}
                  </p>
                  <p className="text-[11px] text-slate-700 font-medium">
                    Contact: {selectedForPrint.emergencyContactName}
                  </p>
                </div>
              </div>

              {/* Footer instruction */}
              <div className="pt-2 border-t border-slate-200 text-center">
                <p className="text-[10px] text-slate-600 font-semibold">
                  Scan QR with any smartphone camera to share location and view emergency instructions.
                </p>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-border">
              <Button variant="outline" size="sm" onClick={() => setSelectedForPrint(null)}>
                Close
              </Button>
              <Button variant="primary" size="sm" onClick={handlePrint}>
                <Printer className="w-4 h-4 mr-1" />
                Print Now
              </Button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  )
}
