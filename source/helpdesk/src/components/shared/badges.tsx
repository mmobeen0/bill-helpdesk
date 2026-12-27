import { Check, CircleX, Clock, Loader2, TriangleAlert } from 'lucide-react'
import type { ReactNode } from 'react'
import type { CaseStatus, ProcessingState } from '@/lib/types'
import { cn } from '@/lib/utils'

export type Tone = 'success' | 'warning' | 'danger' | 'neutral'

/** Only problems are tinted; settled states stay quiet. */
const TONES: Record<Tone, string> = {
  success: 'bg-muted text-muted-foreground',
  warning: 'bg-warning/12 text-warning-text',
  danger: 'bg-destructive/12 text-destructive',
  neutral: 'bg-muted text-muted-foreground',
}

export const ToneBadge = ({
  tone,
  children,
}: {
  tone: Tone
  children: ReactNode
}) => (
  <span
    className={cn(
      'inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium whitespace-nowrap [&>svg]:size-3.5',
      TONES[tone],
    )}
  >
    {children}
  </span>
)

export const CaseBadge = ({
  state,
  status,
}: {
  state: ProcessingState
  status: CaseStatus | null
}) => {
  if (state === 'queued') {
    return (
      <ToneBadge tone="neutral">
        <Clock /> Queued
      </ToneBadge>
    )
  }
  if (state === 'processing') {
    return (
      <ToneBadge tone="neutral">
        <Loader2 className="animate-spin" /> Reading
      </ToneBadge>
    )
  }
  if (state === 'failed') {
    return (
      <ToneBadge tone="danger">
        <CircleX /> Failed
      </ToneBadge>
    )
  }
  return status === 'Needs review' ? (
    <ToneBadge tone="warning">
      <TriangleAlert /> Needs review
    </ToneBadge>
  ) : (
    <ToneBadge tone="success">
      <Check /> Ready
    </ToneBadge>
  )
}
