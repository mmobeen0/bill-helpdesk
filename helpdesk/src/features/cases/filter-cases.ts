import type { CaseSummary } from '@/lib/types'

export type StatusFilter = 'all' | 'review' | 'ready' | 'pending' | 'failed'
export type SortKey = 'newest' | 'due' | 'amount'

export interface CaseQuery {
  search: string
  status: StatusFilter
  provider: string
  sort: SortKey
}

export const statusOf = (item: CaseSummary): Exclude<StatusFilter, 'all'> => {
  if (item.state === 'failed') return 'failed'
  if (item.state !== 'done') return 'pending'
  return item.status === 'Needs review' ? 'review' : 'ready'
}

export const filterCases = (
  cases: CaseSummary[],
  { search, status, provider, sort }: CaseQuery,
): CaseSummary[] => {
  const needle = search.trim().toLowerCase()
  const found = cases.filter(
    (item) =>
      (status === 'all' || statusOf(item) === status) &&
      (provider === 'all' || item.provider === provider) &&
      item.filename.toLowerCase().includes(needle),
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
