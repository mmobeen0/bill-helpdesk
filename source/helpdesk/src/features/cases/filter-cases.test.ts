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

describe('filterCases search and amount', () => {
  const base = {
    search: '',
    status: 'all',
    provider: 'all',
    sort: 'newest',
  } as const
  const priced = [
    make('small', { payable_within_due_date: 100 }),
    make('large', { payable_within_due_date: 5000, provider: 'LESCO' }),
    make('unread', { payable_within_due_date: null, provider: null }),
  ]
  const ids = (query: Partial<Parameters<typeof filterCases>[1]>): string[] =>
    filterCases(priced, { ...base, ...query }).map((item) => item.id)

  it('keeps amounts within the limits, inclusive', () => {
    expect(ids({ min: 100, max: 100 })).toEqual(['small'])
    expect(ids({ min: 101 })).toEqual(['large'])
    expect(ids({})).toHaveLength(3)
  })

  it('accepts several providers at once', () => {
    expect(ids({ provider: 'KE,LESCO' }).sort()).toEqual(['large', 'small'])
    expect(ids({ provider: 'LESCO' })).toEqual(['large'])
  })

  it('matches the provider and month as well as the name', () => {
    expect(ids({ search: 'k-electric' })).toEqual(['small'])
    expect(ids({ search: 'lesco' })).toEqual(['large'])
    expect(ids({ search: 'sep 2026' })).toHaveLength(3)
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
