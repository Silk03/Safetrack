import { useNavigate } from 'react-router-dom'
import { Eye, Edit2, Archive, RefreshCw, Trash2, QrCode, Phone } from 'lucide-react'
import { Card, CardHeader, CardTitle, CardContent } from '../ui/Card'
import { Button } from '../ui/Button'
import { Badge } from '../ui/Badge'
import type { ElderlyProfile } from '../../types'

interface ElderlyCardProps {
  elderly: ElderlyProfile
  onView: (elderly: ElderlyProfile) => void
  onViewQr?: (elderly: ElderlyProfile) => void
  onEdit: (elderly: ElderlyProfile) => void
  onArchive: (elderly: ElderlyProfile) => void
  onRestore: (elderly: ElderlyProfile) => void
  onDelete: (elderly: ElderlyProfile) => void
}

export function ElderlyCard({
  elderly,
  onView,
  onViewQr,
  onEdit,
  onArchive,
  onRestore,
  onDelete,
}: ElderlyCardProps) {
  const navigate = useNavigate()

  const calculateAge = (dob: string) => {
    if (!dob) return 0
    const birthDate = new Date(dob)
    const diff = Date.now() - birthDate.getTime()
    const ageDate = new Date(diff)
    return Math.abs(ageDate.getUTCFullYear() - 1970)
  }

  const age = calculateAge(elderly.dateOfBirth)
  const isDeactivated = elderly.qrStatus === 'deactivated'

  return (
    <Card
      className={`flex flex-col justify-between hover:shadow-md transition-shadow border-border overflow-hidden ${
        isDeactivated ? 'bg-muted/15 border-dashed' : ''
      }`}
    >
      <CardHeader className="pb-3">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            {elderly.photoUrl ? (
              <img
                src={elderly.photoUrl}
                alt={elderly.fullName}
                className="w-12 h-12 rounded-full object-cover border-2 border-primary/20 shadow-xs shrink-0"
              />
            ) : (
              <div className="w-12 h-12 rounded-full bg-primary/10 text-primary flex items-center justify-center font-bold text-base border border-primary/20 shrink-0">
                {elderly.fullName.charAt(0)}
              </div>
            )}
            <div className="min-w-0">
              <CardTitle className="text-base font-semibold leading-tight truncate">
                {elderly.fullName}
              </CardTitle>
              <p className="text-xs text-muted-foreground mt-0.5">
                {age > 0 ? `${age} years old` : 'Age unrecorded'} &bull; {elderly.gender}
              </p>
            </div>
          </div>
          <Badge variant={elderly.qrStatus} className="shrink-0" />
        </div>
      </CardHeader>

      <CardContent className="space-y-3 pb-4">
        {/* Emergency Contact */}
        <div className="rounded-lg bg-muted/40 p-2.5 border border-border/60 text-xs space-y-1">
          <span className="text-muted-foreground font-medium block">Emergency Contact</span>
          <p className="font-semibold text-foreground truncate">{elderly.emergencyContactName}</p>
          <a
            href={`tel:${elderly.emergencyContactPhone}`}
            className="inline-flex items-center gap-1.5 text-primary font-mono text-[11px] hover:underline"
          >
            <Phone className="w-3 h-3" />
            {elderly.emergencyContactPhone}
          </a>
        </div>

        {/* Assistance Preview */}
        <div className="text-xs text-muted-foreground">
          <span className="font-medium text-foreground block mb-0.5">Assistance Notes:</span>
          <p className="line-clamp-2 italic leading-relaxed">
            &quot;{elderly.assistanceInstructions}&quot;
          </p>
        </div>
      </CardContent>

      {/* Card Actions Footer - 2 Balanced Rows */}
      <div className="border-t border-border bg-muted/15 p-3 mt-auto space-y-2">
        {/* Row 1: Primary Direct Actions */}
        <div className="grid grid-cols-2 gap-2">
          <Button
            variant="outline"
            size="sm"
            className="w-full text-xs font-semibold h-9"
            onClick={() => onView(elderly)}
            title="View Full Profile Details"
          >
            <Eye className="w-3.5 h-3.5 mr-1.5 text-primary" />
            View Details
          </Button>

          <Button
            variant="outline"
            size="sm"
            className="w-full text-xs font-semibold h-9 text-primary hover:text-primary"
            onClick={() =>
              onViewQr
                ? onViewQr(elderly)
                : navigate(`/qr?search=${encodeURIComponent(elderly.fullName)}`)
            }
            title="View & Manage Emergency QR Bracelet"
          >
            <QrCode className="w-3.5 h-3.5 mr-1.5 text-primary" />
            QR Code
          </Button>
        </div>

        {/* Row 2: Secondary Utilities (Edit, Archive/Restore, Delete) */}
        <div className="flex items-center justify-between pt-1.5 border-t border-border/50">
          <button
            type="button"
            onClick={() => onEdit(elderly)}
            className="inline-flex items-center gap-1.5 py-1.5 px-2.5 rounded-md text-muted-foreground hover:text-foreground hover:bg-muted font-medium transition-colors cursor-pointer text-xs"
            title="Edit Profile"
          >
            <Edit2 className="w-3.5 h-3.5" />
            <span>Edit</span>
          </button>

          <div className="flex items-center gap-1.5">
            {elderly.qrStatus === 'active' ? (
              <button
                type="button"
                onClick={() => onArchive(elderly)}
                className="inline-flex items-center gap-1.5 py-1.5 px-2.5 rounded-md text-amber-700 dark:text-amber-400 hover:text-amber-800 dark:hover:text-amber-300 hover:bg-amber-50 dark:hover:bg-amber-950/40 font-medium transition-colors cursor-pointer text-xs"
                title="Archive and Deactivate Bracelet"
              >
                <Archive className="w-3.5 h-3.5" />
                <span>Archive</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => onRestore(elderly)}
                className="inline-flex items-center gap-1.5 py-1.5 px-2.5 rounded-md text-emerald-700 dark:text-emerald-400 hover:text-emerald-800 dark:hover:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 font-medium transition-colors cursor-pointer text-xs"
                title="Restore and Activate Bracelet"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Restore</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => onDelete(elderly)}
              className="inline-flex items-center gap-1.5 py-1.5 px-2.5 rounded-md text-muted-foreground hover:text-destructive hover:bg-destructive/10 font-medium transition-colors cursor-pointer text-xs"
              title="Delete Record"
              aria-label="Delete Record"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Delete</span>
            </button>
          </div>
        </div>
      </div>
    </Card>
  )
}
