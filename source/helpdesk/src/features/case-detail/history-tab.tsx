import { ChartColumn } from 'lucide-react'
import { EmptyState } from '@/components/shared/states'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip'
import { usageSeries, type UsagePoint } from '@/features/case-detail/usage'
import { formatMoney, formatMonth, formatNumber } from '@/lib/format'
import type { Level1, Supplement } from '@/lib/types'
import { cn } from '@/lib/utils'

const NOTE = { high: '▲ Unusually high', low: '▼ Unusually low' } as const

const Bar = ({ point, max }: { point: UsagePoint; max: number }) => (
  <Tooltip>
    <TooltipTrigger
      className="group flex h-full min-w-0 flex-1 flex-col justify-end rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
      aria-label={`${formatMonth(point.month)}: ${formatNumber(point.units)} units`}
    >
      {(point.current || point.unusual) && (
        <span className="mb-1 text-center text-[10px] font-medium tabular-nums">
          {point.unusual === 'high' && '▲'}
          {point.unusual === 'low' && '▼'}
          {formatNumber(point.units)}
        </span>
      )}
      <span
        className={cn(
          'mx-auto w-full max-w-5 rounded-t-full transition-opacity group-hover:opacity-75',
          point.current ? 'bg-chart-1' : 'bg-chart-muted',
        )}
        style={{ height: `${((point.units ?? 0) / max) * 85}%` }}
      />
    </TooltipTrigger>
    <TooltipContent>
      <p className="font-medium">{formatMonth(point.month)}</p>
      <p>{formatNumber(point.units)} units</p>
      <p>{formatMoney(point.billed)}</p>
      {point.unusual && <p>{NOTE[point.unusual]}</p>}
    </TooltipContent>
  </Tooltip>
)

export const HistoryTab = ({
  bill,
  supplement,
}: {
  bill: Level1
  supplement: Supplement
}) => {
  if (supplement.history.length === 0) {
    return (
      <div className="glass rounded-3xl">
        <EmptyState icon={ChartColumn} title="No consumption history on this bill" />
      </div>
    )
  }
  const { points, average } = usageSeries(
    supplement.history,
    bill.bill_month,
    bill.units_consumed,
    bill.current_bill,
  )
  const max = Math.max(1, ...points.map((point) => point.units ?? 0))

  return (
    <div className="space-y-3">
      <section className="glass rounded-3xl p-4">
        <h2 className="font-semibold">Units consumed per month</h2>
        <p className="mt-1 mb-4 text-sm text-muted-foreground">
          {average !== null && `Average of earlier months: ${formatNumber(Math.round(average))} units. `}
          The blue bar is this bill; ▲ ▼ mark months over 50% from average.
        </p>
          <div className="flex h-48 items-stretch gap-0.5 border-b">
            {points.map((point) => (
              <Bar key={point.month} point={point} max={max} />
            ))}
          </div>
          <div className="mt-1 flex gap-0.5 text-[10px] text-muted-foreground">
            {points.map((point) => (
              <span key={point.month} className="flex-1 text-center">
                {formatMonth(point.month).slice(0, 3)}
              </span>
            ))}
          </div>
      </section>

      <div className="overflow-hidden glass rounded-3xl">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="pl-3">Month</TableHead>
              <TableHead className="text-right">Units</TableHead>
              <TableHead className="pr-3 text-right">Billed</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {[...points].reverse().map((point) => (
              <TableRow key={point.month}>
                <TableCell className="pl-3">
                  {formatMonth(point.month)}
                  {point.current && ' (this bill)'}
                </TableCell>
                <TableCell className="text-right tabular-nums">
                  {formatNumber(point.units)}
                </TableCell>
                <TableCell className="pr-3 text-right tabular-nums">
                  {formatMoney(point.billed)}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </div>
  )
}
