import { useState, useEffect } from 'react'
import { Link } from 'react-router-dom'
import { QRCodeSVG } from 'qrcode.react'
import {
  Download,
  Printer,
  RefreshCw,
  Power,
  ExternalLink,
  Phone,
  FileImage,
} from 'lucide-react'
import { Button } from '../ui/Button'
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '../ui/Card'
import { Badge } from '../ui/Badge'
import { downloadSvg, downloadPng } from '../../utils/qrExport'
import { getEffectivePublicUrl } from '../../services/qr/qrService'
import type { ElderlyProfile } from '../../types'

interface QrCardProps {
  profile: ElderlyProfile
  onPrint: (profile: ElderlyProfile) => void
  onRevoke: (profile: ElderlyProfile) => void
  onToggleStatus: (profile: ElderlyProfile) => Promise<void>
  onNotify: (msg: string) => void
}

export function QrCard({
  profile,
  onPrint,
  onRevoke,
  onToggleStatus,
  onNotify,
}: QrCardProps) {
  const [isExportingPng, setIsExportingPng] = useState(false)
  const [isTogglingStatus, setIsTogglingStatus] = useState(false)
  const [, setIpVersion] = useState(0)

  useEffect(() => {
    const onIpChanged = () => setIpVersion((v) => v + 1)
    window.addEventListener('safetrack-host-ip-changed', onIpChanged)
    return () => window.removeEventListener('safetrack-host-ip-changed', onIpChanged)
  }, [])

  const publicUrl = getEffectivePublicUrl(profile.qrToken, profile)
  const isActive = profile.qrStatus === 'active'
  const svgId = `qr-svg-${profile.id}`

  // Download Vector SVG
  const handleDownloadSvg = () => {
    const filename = `SafeTrack-QR-${profile.fullName.replace(/\s+/g, '_')}`
    const success = downloadSvg(svgId, filename)
    if (success) {
      onNotify(`Downloaded vector SVG for ${profile.fullName}`)
    } else {
      onNotify(`Could not download SVG. Please try again.`)
    }
  }

  // Download High-Resolution Raster PNG (300 DPI equivalent)
  const handleDownloadPng = async () => {
    setIsExportingPng(true)
    try {
      const filename = `SafeTrack-QR-HighRes-${profile.fullName.replace(/\s+/g, '_')}`
      const success = await downloadPng(svgId, filename, 4)
      if (success) {
        onNotify(`Exported high-resolution PNG for ${profile.fullName}`)
      } else {
        onNotify(`Could not render high-res PNG. Please try again.`)
      }
    } finally {
      setIsExportingPng(false)
    }
  }

  // Handle status toggle with local loading
  const handleStatusToggle = async () => {
    setIsTogglingStatus(true)
    try {
      await onToggleStatus(profile)
    } finally {
      setIsTogglingStatus(false)
    }
  }

  return (
    <Card
      className={`flex flex-col justify-between transition-all ${
        isActive ? 'border-border' : 'border-slate-300 dark:border-slate-800 opacity-80 bg-muted/10'
      }`}
    >
      <CardHeader className="pb-3">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            {profile.photoUrl ? (
              <img
                src={profile.photoUrl}
                alt={profile.fullName}
                className="w-10 h-10 rounded-full object-cover border-2 border-primary/20 shadow-xs"
              />
            ) : (
              <div className="w-10 h-10 rounded-full bg-primary/10 text-primary flex items-center justify-center font-bold text-sm border border-primary/20">
                {profile.fullName.charAt(0)}
              </div>
            )}
            <div>
              <CardTitle className="text-base font-semibold leading-tight">{profile.fullName}</CardTitle>
              <CardDescription className="text-xs flex items-center gap-1.5 mt-0.5">
                <Phone className="w-3 h-3 text-muted-foreground" />
                <span>
                  {profile.emergencyContactName} ({profile.emergencyContactPhone})
                </span>
              </CardDescription>
            </div>
          </div>
          <Badge variant={profile.qrStatus} />
        </div>
      </CardHeader>

      <CardContent className="space-y-4">
        {/* QR Code & Identification Details */}
        <div className="flex flex-col sm:flex-row items-center gap-4 bg-muted/30 p-4 rounded-xl border border-border">
          {/* Vector SVG container */}
          <div className="p-2.5 bg-white rounded-xl shadow-xs border border-border flex items-center justify-center shrink-0">
            <QRCodeSVG
              id={svgId}
              value={publicUrl}
              size={130}
              level="H"
              includeMargin={false}
            />
          </div>

          {/* Details & Token */}
          <div className="space-y-2 text-xs w-full min-w-0">
            <div>
              <span className="text-muted-foreground block font-medium">Public Assistance URL</span>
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
              <span className="text-muted-foreground block font-medium">Cryptographic Token</span>
              <span className="font-mono text-[10px] text-foreground bg-background px-2 py-0.5 rounded border border-border inline-block truncate max-w-[210px]">
                {profile.qrToken}
              </span>
            </div>

            <div className="pt-1 flex items-center gap-2">
              <Link to={`/s/${profile.qrToken}`} target="_blank" rel="noopener noreferrer">
                <Button size="sm" variant="outline" className="text-xs h-8">
                  <ExternalLink className="w-3 h-3 mr-1 text-primary" />
                  Test Public Scan
                </Button>
              </Link>
            </div>
          </div>
        </div>

        {/* Finder instructions preview */}
        <div className="text-xs text-muted-foreground italic bg-muted/20 p-2.5 rounded-lg border border-border/50">
          Finder Instructions: &quot;{profile.assistanceInstructions}&quot;
        </div>
      </CardContent>

      {/* Action Buttons */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border px-4 sm:px-6 py-3 bg-muted/10 mt-auto">
        {/* Export & Print actions */}
        <div className="flex items-center gap-1.5">
          <Button
            size="sm"
            variant="outline"
            className="text-xs h-8"
            onClick={handleDownloadSvg}
            title="Download Vector SVG file"
          >
            <Download className="w-3.5 h-3.5 mr-1" />
            SVG
          </Button>
          <Button
            size="sm"
            variant="outline"
            className="text-xs h-8"
            onClick={handleDownloadPng}
            isLoading={isExportingPng}
            title="Download high-resolution PNG for print shops"
          >
            <FileImage className="w-3.5 h-3.5 mr-1" />
            PNG (300 DPI)
          </Button>
          <Button
            size="sm"
            variant="outline"
            className="text-xs h-8"
            onClick={() => onPrint(profile)}
            title="Print wallet card or wristband tag"
          >
            <Printer className="w-3.5 h-3.5 mr-1" />
            Print
          </Button>
        </div>

        {/* Life-cycle controls */}
        <div className="flex items-center gap-1.5 ml-auto">
          <Button
            size="sm"
            variant="ghost"
            className="text-xs h-8 text-muted-foreground hover:text-foreground"
            onClick={() => onRevoke(profile)}
            title="Safely replace token if physical bracelet was lost"
          >
            <RefreshCw className="w-3.5 h-3.5 mr-1" />
            Replace
          </Button>

          <Button
            size="sm"
            variant={isActive ? 'destructive' : 'secondary'}
            className="text-xs h-8"
            onClick={handleStatusToggle}
            isLoading={isTogglingStatus}
          >
            <Power className="w-3.5 h-3.5 mr-1" />
            {isActive ? 'Deactivate' : 'Activate'}
          </Button>
        </div>
      </div>
    </Card>
  )
}
