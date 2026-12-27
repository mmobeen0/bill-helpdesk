import type { MonthUsage } from '@/lib/types'

export interface UsagePoint {
  month: string
  units: number | null
  billed: number | null
  current: boolean
  unusual: 'high' | 'low' | null
}

/** Months oldest first; unusual means more than 50% away from the history mean. */
export const usageSeries = (
  history: MonthUsage[],
  billMonth: string | null,
  units: number | null,
  billed: number | null,
): { points: UsagePoint[]; average: number | null } => {
  const past = history.filter((row) => row.month !== billMonth)
  const known = past.flatMap((row) => (row.units === null ? [] : [row.units]))
  const average = known.length
    ? known.reduce((total, value) => total + value, 0) / known.length
    : null
  const flag = (value: number | null): UsagePoint['unusual'] => {
    if (value === null || !average) return null
    if (value > average * 1.5) return 'high'
    return value < average * 0.5 ? 'low' : null
  }
  const rows = past.map((row) => ({
    month: row.month,
    units: row.units,
    billed: row.billed_amount,
    current: false,
  }))
  if (billMonth) rows.push({ month: billMonth, units, billed, current: true })
  return {
    average,
    points: rows
      .sort((a, b) => a.month.localeCompare(b.month))
      .map((row) => ({ ...row, unusual: flag(row.units) })),
  }
}
