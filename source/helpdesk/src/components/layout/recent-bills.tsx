import { Loader2 } from 'lucide-react'
import { NavLink } from 'react-router'
import { isPending, useCases } from '@/hooks/use-cases'
import { formatMonth } from '@/lib/format'
import type { CaseSummary } from '@/lib/types'
import { cn } from '@/lib/utils'

const SHOWN = 8

const describe = (item: CaseSummary): string => {
  if (item.state === 'queued') return 'Waiting in line'
  if (item.state === 'processing') return 'Reading now…'
  if (item.state === 'failed') return 'Couldn’t be read'
  const what = [item.provider, item.bill_month && formatMonth(item.bill_month)]
    .filter(Boolean)
    .join(', ')
  const review = item.status === 'Needs review' ? 'needs review' : 'ready'
  return what ? `${what}, ${review}` : review
}

const Marker = ({ item }: { item: CaseSummary }) => {
  if (isPending(item.state)) {
    return (
      <Loader2 className="size-3 shrink-0 text-primary motion-safe:animate-spin" />
    )
  }
  return (
    <span
      aria-hidden="true"
      className={cn(
        'mx-0.5 size-2 shrink-0 rounded-full',
        item.state === 'failed'
          ? 'bg-destructive'
          : item.status === 'Needs review'
            ? 'bg-warning'
            : 'bg-success',
      )}
    />
  )
}

/** The latest uploads, newest first; only the wide sidebar has room. */
export const RecentBills = () => {
  const { data } = useCases()
  const recent = data?.slice(0, SHOWN) ?? []
  if (recent.length === 0) return null

  return (
    <section
      aria-labelledby="recent-bills"
      className="mt-4 flex min-h-0 flex-col border-t pt-4 max-xl:hidden"
    >
      <h2
        id="recent-bills"
        className="mb-1 px-3 text-xs font-semibold text-muted-foreground"
      >
        Recent bills
      </h2>
      <ul className="min-h-0 overflow-y-auto">
        {recent.map((item) => (
          <li key={item.id}>
            <NavLink
              to={`/cases/${item.id}`}
              title={item.filename}
              className={({ isActive }) =>
                cn(
                  'flex items-center gap-3 rounded-2xl px-3 py-2 outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset',
                  isActive ? 'bg-popover shadow-sm' : 'hover:bg-muted',
                )
              }
            >
              <Marker item={item} />
              <span className="min-w-0">
                <span className="block truncate text-sm font-medium">
                  {item.filename}
                </span>
                <span className="block truncate text-xs text-muted-foreground">
                  {describe(item)}
                </span>
              </span>
            </NavLink>
          </li>
        ))}
      </ul>
    </section>
  )
}
