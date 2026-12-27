import { Check, ChevronDown, Search, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Input } from '@/components/ui/input'
import { Slider } from '@/components/ui/slider'
import { PROVIDER_OPTIONS } from '@/features/cases/filter-cases'
import { formatMoney } from '@/lib/format'

/** Without the "all" entry: no box ticked already means that. */
const PROVIDERS = PROVIDER_OPTIONS.slice(1)

export interface OverviewQuery {
  search: string
  provider: string
  min: number | null
  max: number | null
}

interface OverviewFiltersProps {
  query: OverviewQuery
  /** The top of the slider: the largest amount, rounded up. */
  ceiling: number
  step: number
  shown: number
  total: number
  onChange: (changes: Partial<OverviewQuery>) => void
  onClear: () => void
}

export const OverviewFilters = ({
  query,
  ceiling,
  step,
  shown,
  total,
  onChange,
  onClear,
}: OverviewFiltersProps) => {
  const low = Math.min(query.min ?? 0, ceiling)
  const high = Math.min(query.max ?? ceiling, ceiling)
  const selected = query.provider === 'all' ? [] : query.provider.split(',')
  const handleProvider = (value: string): void => {
    const next = selected.includes(value)
      ? selected.filter((item) => item !== value)
      : [...selected, value]
    onChange({ provider: next.join(',') || 'all' })
  }
  const names = PROVIDERS.filter(([value]) => selected.includes(value)).map(
    ([, label]) => label,
  )
  const summary =
    names.length === 0 || names.length === PROVIDERS.length
      ? 'All providers'
      : names.join(', ')
  const active =
    query.search !== '' ||
    query.provider !== 'all' ||
    query.min !== null ||
    query.max !== null

  return (
    <section aria-label="Find bills" className="glass mb-4 rounded-3xl p-4">
      <div className="flex flex-wrap items-center gap-x-6 gap-y-4">
        <div className="relative min-w-60 flex-1">
          <Search className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            type="search"
            value={query.search}
            onChange={(event) => onChange({ search: event.target.value })}
            placeholder="Search by name, provider or month"
            aria-label="Search by name, provider or month"
            className="h-10 bg-card pl-9"
          />
        </div>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              variant="outline"
              aria-label={`Providers: ${summary}`}
              className="h-10 min-w-44 justify-between gap-3 bg-card font-normal"
            >
              <span className="truncate">{summary}</span>
              <ChevronDown className="text-muted-foreground" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" className="min-w-44">
            {PROVIDERS.map(([value, label]) => (
              <DropdownMenuCheckboxItem
                key={value}
                checked={selected.includes(value)}
                onCheckedChange={() => handleProvider(value)}
                // Stays open, so that several can be ticked in one visit.
                onSelect={(event) => event.preventDefault()}
                // The box below replaces the menu's own tick.
                className="group cursor-pointer gap-2.5 py-2 pr-2 [&>[data-slot=dropdown-menu-checkbox-item-indicator]]:hidden"
              >
                <span
                  aria-hidden="true"
                  className="grid size-4 place-items-center rounded border border-muted-foreground/50 group-data-[state=checked]:border-primary group-data-[state=checked]:bg-primary"
                >
                  <Check className="size-3 text-primary-foreground! opacity-0 **:text-primary-foreground! group-data-[state=checked]:opacity-100" />
                </span>
                {label}
              </DropdownMenuCheckboxItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
        <div className="w-72 max-sm:w-full">
          <p className="mb-1 flex justify-between gap-2 text-xs text-muted-foreground tabular-nums">
            <span>Amount</span>
            <span className="font-medium text-foreground">
              {formatMoney(low)} to {formatMoney(high)}
            </span>
          </p>
          <Slider
            min={0}
            max={ceiling}
            step={step}
            value={[low, high]}
            thumbLabels={['Lowest amount', 'Highest amount']}
            // An end left at its limit means no limit on that side.
            onValueChange={([min, max]) =>
              onChange({
                min: min > 0 ? min : null,
                max: max < ceiling ? max : null,
              })
            }
          />
        </div>
      </div>
      {active && (
        <div className="mt-3 flex items-center justify-between gap-3 border-t pt-3 text-sm">
          <p role="status" className="text-muted-foreground">
            Showing {shown} of {total} bills
          </p>
          <Button variant="ghost" size="sm" onClick={onClear}>
            <X /> Clear filters
          </Button>
        </div>
      )}
    </section>
  )
}
