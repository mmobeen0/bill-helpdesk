import { describe, expect, it } from 'vitest'
import { summarize } from '../dashboard/summarize'
import { filterCases } from './filter-cases'
import type { CaseSummary } from '@/lib/types'

const make = (id: string, extra: Partial<CaseSummary>): CaseSummary => ({
  id,
  filename: `${id}.png`,
  created_at: '2026-12-01T00:00:00Z',
  state: 'done',
  error: null,
  provider: 'KE',
  bill_month: '2026-09',
  payable_within_due_date: 100,
  due_date: '2027-01-05',
  status: 'Ready',
  ...extra,
})

const cases = [
  make('late', { due_date: '2026-10-01', status: 'Needs review' }),
  make('soon', { due_date: '2026-12-28', provider: 'LESCO' }),
  make('broken', { state: 'failed', due_date: null, status: null }),
]

describe('filterCases', () => {
  it('filters by status and provider and sorts by due date', () => {
    const base = { search: '', provider: 'all', sort: 'due' } as const
    expect(filterCases(cases, { ...base, status: 'review' })).toHaveLength(1)
    expect(
      filterCases(cases, { ...base, status: 'all' }).map((item) => item.id),
    ).toEqual(['late', 'soon', 'broken'])
  })
})

describe('summarize', () => {
  it('counts statuses and lists upcoming dates before overdue ones', () => {
    const result = summarize(cases, new Date(2026, 11, 26))
    expect(result.counts).toEqual({ review: 1, ready: 1, pending: 0, failed: 1 })
    expect(result.overdue).toBe(1)
    expect(result.deadlines.map(({ item, days }) => [item.id, days])).toEqual([
      ['soon', 2],
      ['late', -86],
    ])
  })
})
