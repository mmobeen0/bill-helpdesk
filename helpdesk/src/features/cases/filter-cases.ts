import { formatMonth } from '@/lib/format'
import type { CaseSummary } from '@/lib/types'

export const PROVIDER_OPTIONS: [value: string, label: string][] = [
  ['all', 'All providers'],
  ['KE', 'K-Electric'],
  ['LESCO', 'LESCO'],
  ['IESCO', 'IESCO'],
]

export type StatusFilter = 'all' | 'review' | 'ready' | 'pending' | 'failed'
export type SortKey = 'newest' | 'due' | 'amount'

export interface CaseQuery {
  search: string
  status: StatusFilter
  /** `all`, or provider codes separated by commas. */
  provider: string
  sort: SortKey
  min?: number | null
  max?: number | null
}

/** File name, provider and bill month, so that any of them can be searched. */
const searchable = ({ filename, provider, bill_month }: CaseSummary): string =>
  [
    filename,
    provider,
    provider === 'KE' ? 'K-Electric' : '',
    bill_month ? formatMonth(bill_month) : '',
  ]
    .join(' ')
    .toLowerCase()

/** A bill with no amount is outside any range that has a limit. */
const inRange = (
  amount: number | null,
  min: number | null,
  max: number | null,
): boolean => {
  if (min === null && max === null) return true
  if (amount === null) return false
  return amount >= (min ?? -Infinity) && amount <= (max ?? Infinity)
}

export const statusOf = (item: CaseSummary): Exclude<StatusFilter, 'all'> => {
  if (item.state === 'failed') return 'failed'
  if (item.state !== 'done') return 'pending'
  return item.status === 'Needs review' ? 'review' : 'ready'
}

export const filterCases = (
  cases: CaseSummary[],
  { search, status, provider, sort, min = null, max = null }: CaseQuery,
): CaseSummary[] => {
  const needle = search.trim().toLowerCase()
  const found = cases.filter(
    (item) =>
      (status === 'all' || statusOf(item) === status) &&
      (provider === 'all' ||
        provider.split(',').includes(item.provider ?? '')) &&
      searchable(item).includes(needle) &&
      inRange(item.payable_within_due_date, min, max),
  )
  if (sort === 'due') {
    return found.sort((a, b) =>
      (a.due_date ?? '9999').localeCompare(b.due_date ?? '9999'),
    )
  }
  if (sort === 'amount') {
    return found.sort(
      (a, b) =>
        (b.payable_within_due_date ?? -Infinity) -
        (a.payable_within_due_date ?? -Infinity),
    )
  }
  return found.sort((a, b) => b.created_at.localeCompare(a.created_at))
}
