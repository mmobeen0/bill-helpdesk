import type { Locate } from '@/features/case-detail/locate'
import { formatDate, formatNumber } from '@/lib/format'
import type { Level1 } from '@/lib/types'

/** The figures a customer asks about first. */
export const BillStub = ({
  bill,
  locate,
}: {
  bill: Level1
  locate: Locate
}) => (
  <div className="glass mb-3 flex flex-wrap items-end justify-between gap-x-6 gap-y-3 rounded-3xl p-4">
    <div
      className="locatable rounded-2xl px-3 py-1"
      {...locate('payable_within_due_date')}
    >
      <p className="text-sm text-muted-foreground">
        Payable by {formatDate(bill.due_date)}
      </p>
      <p className="text-4xl font-light tracking-tight tabular-nums">
        <span className="mr-1.5 text-base text-muted-foreground">PKR</span>
        {formatNumber(bill.payable_within_due_date)}
      </p>
    </div>
    <dl className="flex gap-2">
      {(
        [
          ['After due date', formatNumber(bill.payable_after_due_date), 'payable_after_due_date'],
          ['Units', formatNumber(bill.units_consumed), 'units_consumed'],
        ] as const
      ).map(([term, value, key]) => (
        <div key={key} className="locatable rounded-2xl px-3 py-1" {...locate(key)}>
          <dt className="text-sm text-muted-foreground">{term}</dt>
          <dd className="text-2xl font-light tracking-tight tabular-nums">{value}</dd>
        </div>
      ))}
    </dl>
  </div>
)
