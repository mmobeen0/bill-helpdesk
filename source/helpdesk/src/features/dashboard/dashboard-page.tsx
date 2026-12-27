import { ChevronRight, SearchX } from 'lucide-react'
import { Link, useSearchParams } from 'react-router'
import { CaseBadge, ToneBadge } from '@/components/shared/badges'
import { PageHeader } from '@/components/layout/page-header'
import { EmptyState, ErrorState } from '@/components/shared/states'
import { Skeleton } from '@/components/ui/skeleton'
import { filterCases, statusOf } from '@/features/cases/filter-cases'
import {
  OverviewFilters,
  type OverviewQuery,
} from '@/features/dashboard/overview-filters'
import { reviewReason } from '@/features/dashboard/reason'
import { summarize, type Dashboard } from '@/features/dashboard/summarize'
import { UploadDropzone } from '@/features/upload/upload-dropzone'
import { useCaseDetails, useCases } from '@/hooks/use-cases'
import { describeDue, formatMoney } from '@/lib/format'
import type { CaseSummary } from '@/lib/types'
import { cn } from '@/lib/utils'

const SEGMENTS = [
  { key: 'review', label: 'need review', color: 'bg-warning' },
  { key: 'failed', label: 'failed', color: 'bg-destructive' },
  { key: 'pending', label: 'being read', color: 'bg-chart-muted' },
  { key: 'ready', label: 'ready', color: 'bg-primary' },
] as const

const SLIDER_STEP = 500
const PARAMS = { search: 'q', provider: 'provider', min: 'min', max: 'max' }

const toAmount = (value: string | null): number | null =>
  value !== null && Number.isFinite(Number(value)) ? Number(value) : null

const headline = (count: number): string => {
  if (count === 0) return 'nothing waiting for review'
  return count === 1 ? 'bill needs a second look' : 'bills need a second look'
}

const Summary = ({
  data,
  total,
  filtered,
}: {
  data: Dashboard
  total: number
  filtered: boolean
}) => {
  const flagged = data.counts.review + data.counts.failed
  return (
    <section className="glass rounded-3xl p-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <p className="flex items-baseline gap-3">
          <span className="text-7xl font-extralight tracking-tighter tabular-nums">
            {flagged}
          </span>
          <span className="text-lg text-muted-foreground">{headline(flagged)}</span>
        </p>
        <p className="text-right">
          <span className="block text-2xl font-light tracking-tight tabular-nums">
            {formatMoney(data.totalPayable)}
          </span>
          <span className="text-sm text-muted-foreground">
            payable across {total} bills
          </span>
        </p>
      </div>

      <div className="mt-5 flex h-2 gap-1" aria-hidden="true">
        {SEGMENTS.map(({ key, color }) =>
          data.counts[key] ? (
            <span
              key={key}
              className={cn('rounded-full', color)}
              style={{ flexGrow: data.counts[key] }}
            />
          ) : null,
        )}
      </div>
      <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-sm">
        {SEGMENTS.filter(({ key }) => data.counts[key]).map(({ key, label, color }) => {
          const content = (
            <>
              <span className={cn('size-2 rounded-full', color)} />
              <strong className="font-semibold tabular-nums">{data.counts[key]}</strong> {label}
            </>
          )
          // The Bills page has no amount filter, so its count could differ.
          return filtered ? (
            <span key={key} className="flex items-center gap-2">
              {content}
            </span>
          ) : (
            <Link key={key} to={`/cases?status=${key}`} className="flex items-center gap-2 hover:underline">
              {content}
            </Link>
          )
        })}
      </div>
    </section>
  )
}

const Row = ({
  item,
  note,
  days,
}: {
  item: CaseSummary
  note: string
  days: number | undefined
}) => (
  <li>
    <Link
      to={`/cases/${item.id}`}
      className="group grid grid-cols-[1fr_auto_auto] items-center gap-x-4 gap-y-1 rounded-2xl px-3 py-3 outline-none hover:bg-accent focus-visible:bg-accent max-sm:grid-cols-[1fr_auto]"
    >
      <span className="min-w-0">
        <span className="flex flex-wrap items-center gap-x-3">
          <span className="font-medium">{item.filename}</span>
          <CaseBadge state={item.state} status={item.status} />
        </span>
        <span className="mt-0.5 block text-sm text-muted-foreground">{note}</span>
      </span>
      <span className="flex flex-col items-end gap-1">
        <span className="font-medium tabular-nums">
          {formatMoney(item.payable_within_due_date)}
        </span>
        {days !== undefined && (
          <ToneBadge tone={days < 0 ? 'danger' : days <= 3 ? 'warning' : 'neutral'}>
            {describeDue(days)}
          </ToneBadge>
        )}
      </span>
      <ChevronRight className="size-5 text-muted-foreground group-hover:text-primary max-sm:hidden" />
    </Link>
  </li>
)

const Providers = ({ data }: { data: Dashboard }) => (
  <section className="glass rounded-3xl p-5">
    <h2 className="pb-1 text-sm font-semibold text-muted-foreground">By provider</h2>
    <ul>
      {data.providers.map((row) => (
        <li key={row.provider} className="border-b last:border-0">
          <Link to={`/cases?provider=${row.provider}`} className="flex justify-between gap-3 py-3 hover:underline">
            <span>
              <span className="block font-medium">
                {row.provider === 'KE' ? 'K-Electric' : row.provider}
              </span>
              <span className="text-sm text-muted-foreground">
                {row.count} {row.count === 1 ? 'bill' : 'bills'}
              </span>
            </span>
            <span className="font-medium tabular-nums">{formatMoney(row.payable)}</span>
          </Link>
        </li>
      ))}
    </ul>
  </section>
)

export const DashboardPage = () => {
  const { data: cases, error, refetch } = useCases()
  const [params, setParams] = useSearchParams()
  const query: OverviewQuery = {
    search: params.get(PARAMS.search) ?? '',
    provider: params.get(PARAMS.provider) ?? 'all',
    min: toAmount(params.get(PARAMS.min)),
    max: toAmount(params.get(PARAMS.max)),
  }
  const visible = filterCases([...(cases ?? [])], {
    ...query,
    status: 'all',
    sort: 'newest',
  })
  const filtered = params.size > 0
  const data = summarize(visible)
  const details = useCaseDetails(
    data.attention.filter((item) => item.state === 'done').map((item) => item.id),
  )

  if (error && !cases) return <ErrorState error={error} onRetry={refetch} />
  if (!cases) return <Skeleton className="h-64" />

  const days = new Map(data.deadlines.map(({ item, days }) => [item.id, days]))
  const queue = data.attention
  const rest = visible.filter((item) => !queue.includes(item))
  const largest = Math.max(
    0,
    ...cases.map((item) => item.payable_within_due_date ?? 0),
  )
  const ceiling = Math.max(1, Math.ceil(largest / SLIDER_STEP)) * SLIDER_STEP
  const overall = summarize(cases)

  const handleFilter = (changes: Partial<OverviewQuery>): void =>
    setParams(
      (current) => {
        Object.entries(changes).forEach(([key, value]) => {
          const name = PARAMS[key as keyof OverviewQuery]
          if (value === null || value === '' || value === 'all') {
            current.delete(name)
          } else current.set(name, String(value))
        })
        return current
      },
      { replace: true, preventScrollReset: true },
    )
  const handleClear = (): void =>
    setParams({}, { replace: true, preventScrollReset: true })

  const note = (item: CaseSummary): string => {
    if (item.error) return item.error.message
    const full = details.get(item.id)
    if (statusOf(item) === 'review') {
      return full ? reviewReason(full) : 'Loading the check results…'
    }
    if (statusOf(item) === 'pending') return 'Reading the bill now'
    return `${item.provider} bill, checks found no mismatch`
  }

  const list = (title: string, items: CaseSummary[], empty: string) => (
    <section className="glass rounded-3xl p-3">
      <h2 className="px-3 pt-2 pb-1 text-sm font-semibold text-muted-foreground">{title}</h2>
      {items.length ? (
        <ul>
          {items.map((item) => (
            <Row key={item.id} item={item} note={note(item)} days={days.get(item.id)} />
          ))}
        </ul>
      ) : (
        <p className="px-3 py-4 text-muted-foreground">{empty}</p>
      )}
    </section>
  )

  return (
    <>
      <PageHeader title="Overview" description="What needs your attention across customer bills." />
      <OverviewFilters
        query={query}
        ceiling={ceiling}
        step={SLIDER_STEP}
        shown={visible.length}
        total={cases.length}
        onChange={handleFilter}
        onClear={handleClear}
      />
      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="min-w-0 space-y-4">
          {filtered && visible.length === 0 ? (
            <section className="glass rounded-3xl">
              <EmptyState
                icon={SearchX}
                title="No bills match"
                description="Try a different search, or clear the filters."
              />
            </section>
          ) : (
            <>
              <Summary data={data} total={visible.length} filtered={filtered} />
              {list(
                'Review queue',
                queue,
                filtered
                  ? 'None of the matching bills need review.'
                  : 'The queue is clear. New flagged bills appear here.',
              )}
              {rest.length > 0 && list('Everything else', rest, '')}
            </>
          )}
        </div>
        <div className="space-y-4 max-lg:contents">
          <UploadDropzone className="max-lg:order-first" />
          <Providers data={overall} />
        </div>
      </div>
    </>
  )
}
