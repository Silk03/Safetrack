import { useState } from 'react'
import { AlertTriangle, RefreshCw, ShieldAlert, CheckCircle2 } from 'lucide-react'
import { Modal } from '../ui/Modal'
import { Button } from '../ui/Button'
import type { ElderlyProfile } from '../../types'

interface QrRevokeModalProps {
  isOpen: boolean
  onClose: () => void
  profile: ElderlyProfile | null
  onConfirmRevoke: (profile: ElderlyProfile) => Promise<void>
}

export function QrRevokeModal({
  isOpen,
  onClose,
  profile,
  onConfirmRevoke,
}: QrRevokeModalProps) {
  const [isSubmitting, setIsSubmitting] = useState(false)

  if (!profile) return null

  const handleConfirm = async () => {
    setIsSubmitting(true)
    try {
      await onConfirmRevoke(profile)
      onClose()
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Revoke & Replace QR Bracelet Token"
      description="Issue a new cryptographic identifier for this senior's emergency bracelet."
      maxWidth="md"
    >
      <div className="space-y-4">
        {/* Warning Callout */}
        <div className="rounded-xl border border-destructive/30 bg-destructive/10 p-4 text-xs text-destructive-foreground dark:text-red-300 space-y-2">
          <div className="flex items-center gap-2 font-bold text-sm text-destructive dark:text-red-400">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>Important Physical Safety Notice</span>
          </div>
          <p className="leading-relaxed">
            Replacing this token will <strong>immediately deactivate the senior&apos;s current physical bracelet</strong>.
            Any person who scans the old QR code will see an expired code notice and will be prompted to contact you directly.
          </p>
          <div className="flex items-center gap-1.5 font-medium text-[11px] text-destructive/90 dark:text-red-400">
            <ShieldAlert className="w-3.5 h-3.5" />
            <span>Only proceed if the physical bracelet was lost, damaged, or compromised.</span>
          </div>
        </div>

        {/* Affected Senior Profile Details */}
        <div className="rounded-xl bg-muted/40 p-3.5 border border-border text-xs space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-muted-foreground">Senior Profile:</span>
            <span className="font-semibold text-foreground">{profile.fullName}</span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-muted-foreground">Current Active Token:</span>
            <span className="font-mono text-[11px] bg-background px-2 py-0.5 rounded border border-border">
              {profile.qrToken.slice(0, 10)}...{profile.qrToken.slice(-6)}
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-muted-foreground">Action:</span>
            <span className="font-semibold text-amber-700 dark:text-amber-400 flex items-center gap-1">
              <RefreshCw className="w-3 h-3" /> Revoke Old & Mint New Token
            </span>
          </div>
        </div>

        {/* Action Checkpoint */}
        <p className="text-xs text-muted-foreground leading-relaxed">
          After replacement, you must print or engrave a new QR code for {profile.fullName}.
        </p>

        {/* Modal Actions */}
        <div className="flex items-center justify-end gap-2 pt-3 border-t border-border">
          <Button
            type="button"
            variant="outline"
            onClick={onClose}
            disabled={isSubmitting}
            className="text-xs"
          >
            Keep Current Bracelet
          </Button>
          <Button
            type="button"
            variant="destructive"
            onClick={handleConfirm}
            isLoading={isSubmitting}
            className="text-xs"
          >
            <CheckCircle2 className="w-3.5 h-3.5 mr-1.5" />
            Yes, Revoke & Replace Token
          </Button>
        </div>
      </div>
    </Modal>
  )
}
