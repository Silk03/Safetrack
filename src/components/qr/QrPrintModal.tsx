import { useState, useRef } from 'react'
import { QRCodeSVG } from 'qrcode.react'
import { Printer, CreditCard, Watch, FileText, Phone, AlertCircle, Shield } from 'lucide-react'
import { Modal } from '../ui/Modal'
import { Button } from '../ui/Button'
import { getEffectivePublicUrl } from '../../services/qr/qrService'
import type { ElderlyProfile } from '../../types'

type PrintFormat = 'wallet' | 'wristband' | 'sheet'

interface QrPrintModalProps {
  isOpen: boolean
  onClose: () => void
  profile: ElderlyProfile | null
}

export function QrPrintModal({ isOpen, onClose, profile }: QrPrintModalProps) {
  const [format, setFormat] = useState<PrintFormat>('wallet')
  const printAreaRef = useRef<HTMLDivElement>(null)

  if (!profile) return null

  const publicScanUrl = getEffectivePublicUrl(profile.qrToken, profile)

  const handlePrint = () => {
    window.print()
  }

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={`Print Emergency ID - ${profile.fullName}`}
      description="Choose a physical layout suitable for wallet cards, silicone wristband tags, or emergency caregiver sheets."
      maxWidth="lg"
    >
      <div className="space-y-4">
        {/* Format Selector Tabs */}
        <div className="flex rounded-xl bg-muted p-1 gap-1">
          <button
            type="button"
            onClick={() => setFormat('wallet')}
            className={`flex-1 flex items-center justify-center gap-1.5 py-2 px-3 text-xs font-semibold rounded-lg transition-all cursor-pointer ${
              format === 'wallet'
                ? 'bg-card text-foreground shadow-xs'
                : 'text-muted-foreground hover:text-foreground'
            }`}
          >
            <CreditCard className="w-3.5 h-3.5" />
            <span>Wallet Card (CR80)</span>
          </button>

          <button
            type="button"
            onClick={() => setFormat('wristband')}
            className={`flex-1 flex items-center justify-center gap-1.5 py-2 px-3 text-xs font-semibold rounded-lg transition-all cursor-pointer ${
              format === 'wristband'
                ? 'bg-card text-foreground shadow-xs'
                : 'text-muted-foreground hover:text-foreground'
            }`}
          >
            <Watch className="w-3.5 h-3.5" />
            <span>Wristband Tag (25mm)</span>
          </button>

          <button
            type="button"
            onClick={() => setFormat('sheet')}
            className={`flex-1 flex items-center justify-center gap-1.5 py-2 px-3 text-xs font-semibold rounded-lg transition-all cursor-pointer ${
              format === 'sheet'
                ? 'bg-card text-foreground shadow-xs'
                : 'text-muted-foreground hover:text-foreground'
            }`}
          >
            <FileText className="w-3.5 h-3.5" />
            <span>Emergency Sheet</span>
          </button>
        </div>

        {/* Printable Area Container */}
        <div className="bg-muted/30 p-4 sm:p-6 rounded-2xl border border-border flex items-center justify-center min-h-[300px]">
          <div
            id="safetrack-print-area"
            ref={printAreaRef}
            className="bg-white text-slate-900 border-2 border-slate-900 shadow-md font-sans transition-all"
          >
            {/* FORMAT 1: Standard Wallet Card (CR80) */}
            {format === 'wallet' && (
              <div className="w-[340px] sm:w-[380px] p-5 rounded-2xl space-y-3.5">
                {/* Header banner */}
                <div className="flex items-center justify-between border-b-2 border-slate-900 pb-2.5">
                  <div className="flex items-center gap-2">
                    <div className="w-7 h-7 rounded-lg bg-blue-700 text-white flex items-center justify-center font-bold text-xs">
                      ST
                    </div>
                    <div>
                      <h3 className="font-extrabold text-sm tracking-tight uppercase text-blue-900 leading-none">
                        SafeTrack Emergency ID
                      </h3>
                      <p className="text-[9px] text-slate-600 font-bold tracking-wider mt-0.5">
                        MEDICAL &amp; MEMORY ASSISTANCE
                      </p>
                    </div>
                  </div>
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-amber-100 text-amber-900 border border-amber-300">
                    SCAN FOR INFO
                  </span>
                </div>

                {/* Card Body */}
                <div className="flex items-center gap-4">
                  <div className="p-1.5 bg-white border border-slate-300 rounded-xl shadow-2xs shrink-0">
                    <QRCodeSVG value={publicScanUrl} size={110} level="H" includeMargin={false} />
                  </div>
                  <div className="space-y-1 min-w-0 flex-1">
                    <h4 className="font-black text-lg leading-tight text-slate-900 truncate">
                      {profile.fullName}
                    </h4>
                    <p className="text-[10px] font-bold text-red-600 uppercase tracking-wide">
                      If lost or confused, contact:
                    </p>
                    <p className="font-mono text-xs font-bold text-slate-900 flex items-center gap-1">
                      <Phone className="w-3.5 h-3.5 text-blue-700 shrink-0" />
                      <span>{profile.emergencyContactPhone}</span>
                    </p>
                    <p className="text-[11px] text-slate-700 font-medium truncate">
                      Name: {profile.emergencyContactName}
                    </p>
                  </div>
                </div>

                {/* Assistance Note */}
                <div className="bg-slate-50 p-2 rounded-lg border border-slate-200 text-[10px] text-slate-700 leading-relaxed italic">
                  &quot;{profile.assistanceInstructions}&quot;
                </div>

                {/* Footer instructions */}
                <div className="pt-2 border-t border-slate-200 text-center text-[9px] text-slate-500 font-semibold">
                  Scan QR with any smartphone camera to report found location &amp; call caregiver.
                </div>
              </div>
            )}

            {/* FORMAT 2: Compact Wristband / Watch Tag (25mm) */}
            {format === 'wristband' && (
              <div className="w-[260px] p-4 rounded-xl space-y-2.5 text-center">
                <div className="flex items-center justify-center gap-1.5 border-b border-slate-300 pb-1.5">
                  <Shield className="w-3.5 h-3.5 text-blue-700" />
                  <span className="font-black text-[11px] tracking-wider uppercase text-blue-900">
                    SafeTrack Tag
                  </span>
                </div>

                <div className="flex justify-center p-2 bg-white rounded-lg">
                  <QRCodeSVG value={publicScanUrl} size={130} level="H" includeMargin={false} />
                </div>

                <div className="space-y-0.5">
                  <h4 className="font-black text-sm text-slate-900">{profile.fullName}</h4>
                  <p className="text-[10px] font-bold text-red-600">SCAN TO ASSIST</p>
                  <p className="font-mono text-xs font-bold text-slate-900">
                    {profile.emergencyContactPhone}
                  </p>
                </div>
              </div>
            )}

            {/* FORMAT 3: Full Caregiver Emergency Sheet */}
            {format === 'sheet' && (
              <div className="w-[340px] sm:w-[480px] p-6 rounded-2xl space-y-4">
                <div className="flex items-center justify-between border-b-2 border-slate-900 pb-3">
                  <div>
                    <h3 className="font-black text-lg text-blue-900 tracking-tight">
                      SafeTrack Senior Emergency Handout
                    </h3>
                    <p className="text-xs text-slate-600">
                      Emergency Information &amp; Printable Bracelet Cut-Out
                    </p>
                  </div>
                  <div className="w-8 h-8 rounded-lg bg-blue-700 text-white flex items-center justify-center font-bold text-sm">
                    ST
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-2 text-xs">
                    <div>
                      <span className="font-bold text-slate-500 block uppercase text-[10px]">
                        Senior Name
                      </span>
                      <p className="font-extrabold text-base text-slate-900">{profile.fullName}</p>
                    </div>
                    <div>
                      <span className="font-bold text-slate-500 block uppercase text-[10px]">
                        Emergency Contact
                      </span>
                      <p className="font-bold text-slate-900">{profile.emergencyContactName}</p>
                      <p className="font-mono text-blue-700 font-bold">{profile.emergencyContactPhone}</p>
                    </div>
                    <div>
                      <span className="font-bold text-slate-500 block uppercase text-[10px]">
                        Special Assistance
                      </span>
                      <p className="text-slate-700 italic">{profile.assistanceInstructions}</p>
                    </div>
                  </div>

                  <div className="flex flex-col items-center justify-center border-2 border-dashed border-slate-400 p-3 rounded-xl bg-slate-50 text-center">
                    <span className="text-[9px] font-bold text-slate-500 uppercase mb-2">
                      Cut-Out Wristband / Lanyard Tag
                    </span>
                    <QRCodeSVG value={publicScanUrl} size={110} level="H" includeMargin={false} />
                    <span className="font-mono text-[9px] text-slate-600 mt-1 truncate max-w-[160px]">
                      {profile.qrToken}
                    </span>
                  </div>
                </div>

                <div className="p-2.5 rounded-lg bg-blue-50 border border-blue-200 text-[11px] text-blue-900 flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 text-blue-700 shrink-0 mt-0.5" />
                  <span>
                    Keep this copy in the senior&apos;s home, wallet, or bag. Anyone with a smartphone can
                    scan the QR code to notify the caregiver and transmit their GPS location.
                  </span>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Modal Footer Controls */}
        <div className="flex items-center justify-between pt-3 border-t border-border">
          <p className="text-xs text-muted-foreground hidden sm:block">
            For best durability, laminate printed wallet cards or use water-resistant label tape.
          </p>
          <div className="flex items-center gap-2 ml-auto">
            <Button variant="outline" size="sm" onClick={onClose} className="text-xs">
              Close
            </Button>
            <Button variant="primary" size="sm" onClick={handlePrint} className="text-xs">
              <Printer className="w-4 h-4 mr-1.5" />
              Print Card
            </Button>
          </div>
        </div>
      </div>
    </Modal>
  )
}
