import { statusOf } from '@/features/cases/filter-cases'
import { daysUntil } from '@/lib/format'
import type { CaseSummary, Provider } from '@/lib/types'

export interface Dashboard {
  counts: Record<'review' | 'ready' | 'pending' | 'failed', number>
  providers: { provider: Provider; count: number; payable: number }[]
  totalPayable: number
  overdue: number
  attention: CaseSummary[]
  deadlines: { item: CaseSummary; days: number }[]
}

const PROVIDERS: Provider[] = ['KE', 'LESCO', 'IESCO']

const sum = (cases: CaseSummary[]): number =>
  cases.reduce((total, item) => total + (item.payable_within_due_date ?? 0), 0)

export const summarize = (
  cases: CaseSummary[],
  today: Date = new Date(),
): Dashboard => {
  const counts = { review: 0, ready: 0, pending: 0, failed: 0 }
  cases.forEach((item) => (counts[statusOf(item)] += 1))

  const deadlines = cases
    .flatMap((item) =>
      item.due_date ? [{ item, days: daysUntil(item.due_date, today) }] : [],
    )
    // Upcoming dates first (soonest on top), then the most recently missed.
    .sort((a, b) => {
      if (a.days < 0 !== b.days < 0) return a.days < 0 ? 1 : -1
      return a.days < 0 ? b.days - a.days : a.days - b.days
    })

  return {
    counts,
    providers: PROVIDERS.map((provider) => {
      const own = cases.filter((item) => item.provider === provider)
      return { provider, count: own.length, payable: sum(own) }
    }),
    totalPayable: sum(cases),
    overdue: deadlines.filter(({ days }) => days < 0).length,
    attention: cases.filter((item) =>
      ['review', 'failed'].includes(statusOf(item)),
    ),
    deadlines,
  }
}
