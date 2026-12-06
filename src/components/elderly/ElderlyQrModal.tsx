import { useState, useEffect } from 'react'
import { Link } from 'react-router-dom'
import { QRCodeSVG } from 'qrcode.react'
import {
  ExternalLink,
  Download,
  Copy,
  Check,
  Printer,
  Phone,
  Sparkles,
} from 'lucide-react'
import { Modal } from '../ui/Modal'
import { Button } from '../ui/Button'
import { Badge } from '../ui/Badge'
import { downloadSvg, downloadPng } from '../../utils/qrExport'
import { copyTextToClipboard } from '../../utils/clipboard'
import { getEffectivePublicUrl, getDevHostIp, getDevHttpsPort } from '../../services/qr/qrService'
import type { ElderlyProfile } from '../../types'

interface ElderlyQrModalProps {
  profile: ElderlyProfile | null
  isOpen: boolean
  onClose: () => void
  isNewRegistration?: boolean
}

export function ElderlyQrModal({
  profile,
  isOpen,
  onClose,
  isNewRegistration = false,
}: ElderlyQrModalProps) {
  const [copied, setCopied] = useState(false)
  const [isExportingPng, setIsExportingPng] = useState(false)
  const [feedback, setFeedback] = useState<string | null>(null)
  const [hostIp, setHostIp] = useState<string>(getDevHostIp)

  useEffect(() => {
    const onIpChanged = () => setHostIp(getDevHostIp())
    window.addEventListener('safetrack-host-ip-changed', onIpChanged)
    return () => window.removeEventListener('safetrack-host-ip-changed', onIpChanged)
  }, [])

  if (!profile) return null

  const publicUrl = getEffectivePublicUrl(profile.qrToken, profile)
  const svgId = `elderly-qr-${profile.id}`
  const hostPort =
    getDevHttpsPort() ||
    (typeof window !== 'undefined' && window.location.port ? window.location.port : '5173')

  const showFeedback = (msg: string) => {
    setFeedback(msg)
    setTimeout(() => setFeedback(null), 3000)
  }

  const handleCopyLink = async () => {
    const ok = await copyTextToClipboard(publicUrl)
    if (ok) {
      setCopied(true)
      showFeedback('Public link copied to clipboard!')
      setTimeout(() => setCopied(false), 2000)
    } else {
      showFeedback('Could not copy link automatically.')
    }
  }

  const handleDownloadSvg = () => {
    const filename = `SafeTrack-QR-${profile.fullName.replace(/\s+/g, '_')}`
    const success = downloadSvg(svgId, filename)
    if (success) {
      showFeedback('Vector SVG downloaded.')
    }
  }

  const handleDownloadPng = async () => {
    setIsExportingPng(true)
    try {
      const filename = `SafeTrack-QR-HighRes-${profile.fullName.replace(/\s+/g, '_')}`
      const success = await downloadPng(svgId, filename, 4)
      if (success) {
        showFeedback('High-resolution PNG exported.')
      }
    } finally {
      setIsExportingPng(false)
    }
  }

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={isNewRegistration ? 'Emergency QR Bracelet Ready' : 'Emergency QR Bracelet'}
      description={
        isNewRegistration
          ? `QR code generated successfully for ${profile.fullName}.`
          : `Active emergency identification code for ${profile.fullName}.`
      }
      maxWidth="md"
    >
      <div className="space-y-4">
        {/* Registration celebration banner */}
        {isNewRegistration && (
          <div className="flex items-center gap-2 p-3 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 text-emerald-800 dark:text-emerald-300 text-xs">
            <Sparkles className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>
              <strong>Registration Complete!</strong> The emergency QR bracelet has been generated and activated.
            </span>
          </div>
        )}

        {/* QR Code and Profile Card */}
        <div className="flex flex-col sm:flex-row items-center gap-4 p-4 rounded-xl bg-muted/30 border border-border">
          {/* QR Code Box */}
          <div className="p-3 bg-white rounded-xl shadow-xs border border-border flex items-center justify-center shrink-0">
            <QRCodeSVG
              id={svgId}
              value={publicUrl}
              size={140}
              level="H"
              includeMargin={false}
            />
          </div>

          {/* Profile Details */}
          <div className="space-y-2 text-xs w-full min-w-0">
            <div className="flex items-center justify-between gap-2">
              <div className="text-base font-bold text-foreground truncate">{profile.fullName}</div>
              <Badge variant={profile.qrStatus} />
            </div>

            <div className="rounded-lg bg-card p-2.5 border border-border text-xs space-y-1">
              <span className="text-muted-foreground font-medium block">Emergency Contact</span>
              <p className="font-semibold text-foreground truncate">{profile.emergencyContactName}</p>
              <a
                href={`tel:${profile.emergencyContactPhone}`}
                className="inline-flex items-center gap-1.5 text-primary font-mono text-[11px] hover:underline"
              >
                <Phone className="w-3 h-3" />
                {profile.emergencyContactPhone}
              </a>
            </div>

            {profile.assistanceInstructions && (
              <p className="text-muted-foreground text-[11px] italic line-clamp-2">
                &quot;{profile.assistanceInstructions}&quot;
              </p>
            )}
          </div>
        </div>

        {/* Public Assistance URL & Copy */}
        <div className="space-y-1.5 text-xs">
          <span className="text-muted-foreground font-medium block">Public Assistance Link</span>
          <div className="flex items-center gap-2">
            <input
              type="text"
              readOnly
              value={publicUrl}
              className="flex-1 font-mono text-xs bg-muted/40 border border-border rounded-lg px-3 py-2 text-foreground truncate focus:outline-none"
            />
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleCopyLink}
              className="shrink-0 h-9"
              title="Copy URL"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-emerald-600 mr-1" /> : <Copy className="w-3.5 h-3.5 mr-1" />}
              {copied ? 'Copied' : 'Copy'}
            </Button>
            <Link to={`/s/${profile.qrToken}`} target="_blank" rel="noopener noreferrer">
              <Button type="button" variant="outline" size="sm" className="shrink-0 h-9 text-primary hover:text-primary" title="Test Public Scan">
                <ExternalLink className="w-3.5 h-3.5 mr-1" />
                Test Scan
              </Button>
            </Link>
          </div>
          <p className="text-[11px] text-muted-foreground flex items-center gap-1 pt-0.5">
            <span>
              Smartphone camera scan: Ensure phone is connected to local Wi-Fi (PC IP:{' '}
              <strong>
                {hostIp}:{hostPort}
              </strong>
              ).
            </span>
          </p>
        </div>

        {feedback && (
          <div className="text-xs text-center font-medium text-emerald-700 dark:text-emerald-400 py-1 bg-emerald-50 dark:bg-emerald-950/40 rounded-md border border-emerald-200 dark:border-emerald-900">
            {feedback}
          </div>
        )}

        {/* Modal Actions */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-border">
          <div className="flex items-center gap-2">
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={handleDownloadSvg}
              title="Download Vector SVG"
              className="text-xs h-9"
            >
              <Download className="w-3.5 h-3.5 mr-1" />
              Download SVG
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={handleDownloadPng}
              disabled={isExportingPng}
              isLoading={isExportingPng}
              title="Export High-Res PNG"
              className="text-xs h-9"
            >
              <Download className="w-3.5 h-3.5 mr-1" />
              PNG (300 DPI)
            </Button>
            <Link to={`/qr?search=${encodeURIComponent(profile.fullName)}`}>
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="text-xs h-9"
                title="Open in QR Management Dashboard"
              >
                <Printer className="w-3.5 h-3.5 mr-1" />
                Print Cards
              </Button>
            </Link>
          </div>

          <Button type="button" size="sm" variant="primary" onClick={onClose} className="h-9 px-5">
            Done
          </Button>
        </div>
      </div>
    </Modal>
  )
}
