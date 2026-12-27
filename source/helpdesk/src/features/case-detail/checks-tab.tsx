import { CheckCircle2, CircleHelp, TriangleAlert } from 'lucide-react'
import { ToneBadge } from '@/components/shared/badges'
import { formatNumber } from '@/lib/format'
import type { CheckResult, CheckStatus } from '@/lib/types'

const LOOK = {
  match: { tone: 'success', label: 'Match', icon: CheckCircle2, sign: '=' },
  mismatch: { tone: 'warning', label: 'Doesn’t match', icon: TriangleAlert, sign: '≠' },
  cant_check: { tone: 'neutral', label: 'Can’t check', icon: CircleHelp, sign: '?' },
} as const satisfies Record<CheckStatus, object>

const Figure = ({ term, value }: { term: string; value: number | null }) => (
  <div>
    <dd className="text-3xl font-light tracking-tight tabular-nums">{formatNumber(value)}</dd>
    <dt className="text-xs text-muted-foreground">{term}</dt>
  </div>
)

export const ChecksTab = ({ checks }: { checks: CheckResult[] }) => (
  <ul className="space-y-3">
    {checks.map((check) => {
      const { tone, label, icon: Icon, sign } = LOOK[check.status]
      return (
        <li key={check.name} className="glass rounded-3xl px-5 py-4">
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-semibold">{check.name}</h3>
            <ToneBadge tone={tone}>
              <Icon /> {label}
            </ToneBadge>
          </div>
          <dl className="my-2 flex items-start gap-6">
            <Figure term="Calculated" value={check.computed} />
            <span aria-hidden="true" className="text-2xl text-muted-foreground">
              {sign}
            </span>
            <Figure term="Printed on bill" value={check.printed} />
          </dl>
          <p className="text-sm text-muted-foreground">{check.detail}</p>
        </li>
      )
    })}
  </ul>
)
