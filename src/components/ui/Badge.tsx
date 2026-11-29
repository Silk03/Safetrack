import React from 'react'
import { AlertCircle, CheckCircle2, Clock, Ban } from 'lucide-react'
import { cn } from '../../utils/cn'
import type { QrStatus, ReportStatus } from '../../types'

export type BadgeVariant = QrStatus | ReportStatus | 'default' | 'neutral'

interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  variant?: BadgeVariant
  showIcon?: boolean
}

export function Badge({ className, variant = 'default', showIcon = true, children, ...props }: BadgeProps) {
  const getBadgeConfig = () => {
    switch (variant) {
      case 'active':
        return {
          classes: 'bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800',
          icon: <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />,
          label: 'Active',
        }
      case 'deactivated':
        return {
          classes: 'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700',
          icon: <Ban className="w-3.5 h-3.5 text-slate-500" aria-hidden="true" />,
          label: 'Deactivated',
        }
      case 'pending':
        return {
          classes: 'bg-red-50 text-red-800 border-red-200 dark:bg-red-950/50 dark:text-red-300 dark:border-red-900 animate-pulse',
          icon: <AlertCircle className="w-3.5 h-3.5 text-red-600 dark:text-red-400" aria-hidden="true" />,
          label: 'Action Required',
        }
      case 'contacted':
        return {
          classes: 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800',
          icon: <Clock className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" aria-hidden="true" />,
          label: 'Contacted',
        }
      case 'resolved':
        return {
          classes: 'bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800',
          icon: <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />,
          label: 'Resolved',
        }
      case 'neutral':
      default:
        return {
          classes: 'bg-secondary text-secondary-foreground border-border',
          icon: null,
          label: null,
        }
    }
  }

  const config = getBadgeConfig()

  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium border transition-colors',
        config.classes,
        className,
      )}
      {...props}
    >
      {showIcon && config.icon}
      {children || config.label}
    </span>
  )
}
