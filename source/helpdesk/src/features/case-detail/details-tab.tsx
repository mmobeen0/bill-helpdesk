import type { ReactNode } from 'react'
import type { Locate } from '@/features/case-detail/locate'
import { formatDate, formatMoney, formatMonth, formatNumber, humanize } from '@/lib/format'
import type { LineItem, Level1, Supplement } from '@/lib/types'

const Section = ({ title, children }: { title: string; children: ReactNode }) => (
  <section>
    <h2 className="pb-2 text-sm font-semibold text-muted-foreground">
      {title}
    </h2>
    {children}
  </section>
)

type Row = [label: string, value: ReactNode, key: string]

/** Label and value on ruled lines, like the boxes of a printed bill. */
const Fields = ({ rows, locate }: { rows: Row[]; locate: Locate }) => (
  <dl className="grid gap-x-8 @lg:grid-cols-2">
    {rows.map(([label, value, key]) => (
      <div
        key={key}
        className="locatable flex justify-between gap-4 rounded-lg border-b px-2 py-2"
        {...locate(key)}
      >
        <dt className="text-muted-foreground">{label}</dt>
        <dd className="text-right font-medium break-words">{value}</dd>
      </div>
    ))}
  </dl>
)

const Lines = ({
  group,
  items,
  total,
  empty,
  locate,
}: {
  group: 'charges' | 'taxes'
  locate: Locate
  items: LineItem[]
  total: number | null
  empty: string
}) => (
  <ul>
    {items.length === 0 && <li className="py-2 text-muted-foreground">{empty}</li>}
    {items.map((item, index) => (
      <li
        key={index}
        className="locatable flex justify-between gap-4 rounded-lg border-b px-2 py-2"
        {...locate(`${group}.${index}`)}
      >
        <span>{humanize(item.type)}</span>
        <span className="font-medium tabular-nums">{formatNumber(item.amount)}</span>
      </li>
    ))}
    <li
      className="locatable flex justify-between gap-4 rounded-lg px-2 py-2 font-semibold"
      {...locate(`total_${group}`)}
    >
      <span>Printed total</span>
      <span className="tabular-nums">{formatMoney(total)}</span>
    </li>
  </ul>
)

export const DetailsTab = ({
  bill,
  supplement,
  locate,
}: {
  bill: Level1
  supplement: Supplement
  locate: Locate
}) => (
  <div className="@container space-y-7">
    <Section title="Charges">
      <Lines group="charges" locate={locate} items={bill.charges} total={bill.total_charges} empty="No charge lines were read." />
    </Section>
    <Section title="Taxes">
      <Lines group="taxes" locate={locate} items={bill.taxes} total={bill.total_taxes} empty="No tax breakdown is printed or readable." />
    </Section>
    <Section title="Amounts">
      <Fields
        locate={locate}
        rows={[
          ['Current bill', formatMoney(bill.current_bill), 'current_bill'],
          ['Arrears', formatMoney(bill.arrears), 'arrears'],
          ['Payable by due date', formatMoney(bill.payable_within_due_date), 'payable_within_due_date'],
          ['Payable after due date', formatMoney(bill.payable_after_due_date), 'payable_after_due_date'],
        ]}
      />
    </Section>
    <Section title="Connection and dates">
      <Fields
        locate={locate}
        rows={[
          ['Provider', bill.provider ?? '—', 'provider'],
          ['Tariff', bill.tariff ?? '—', 'tariff'],
          ['Sanctioned load', bill.sanctioned_load_kw === null ? '—' : `${formatNumber(bill.sanctioned_load_kw)} kW`, 'sanctioned_load_kw'],
          ['Bill month', formatMonth(bill.bill_month), 'bill_month'],
          ['Reading date', formatDate(bill.reading_date), 'reading_date'],
          ['Issue date', formatDate(bill.issue_date), 'issue_date'],
          ['Due date', formatDate(bill.due_date), 'due_date'],
          ['Net metering', supplement.is_net_metered === null ? '—' : supplement.is_net_metered ? 'Yes' : 'No', 'net_metering'],
        ]}
      />
    </Section>
    <Section title="Meter readings">
      <Fields
        locate={locate}
        rows={[
          ['Previous', formatNumber(bill.previous_reading), 'previous_reading'],
          ['Current', formatNumber(bill.current_reading), 'current_reading'],
          ['Units consumed', formatNumber(bill.units_consumed), 'units_consumed'],
          ['Multiplying factor', formatNumber(supplement.multiplying_factor), 'multiplying_factor'],
        ]}
      />
    </Section>
    {supplement.late_surcharges.length > 0 && (
      <Section title="Late payment">
        <Fields
        locate={locate}
          rows={supplement.late_surcharges.map((tier, index): Row => [
            tier.label,
            `${tier.payable ?? '—'} (surcharge ${tier.surcharge ?? '—'})`,
            `late.${index}`,
          ])}
        />
      </Section>
    )}
  </div>
)
