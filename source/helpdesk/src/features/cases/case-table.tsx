import { useNavigate, Link } from 'react-router'
import { CaseBadge } from '@/components/shared/badges'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { formatDate, formatMoney, formatMonth } from '@/lib/format'
import type { CaseSummary } from '@/lib/types'

export const CaseTable = ({ cases }: { cases: CaseSummary[] }) => {
  const navigate = useNavigate()
  return (
    <Table>
      <TableHeader className="[&_th]:text-muted-foreground">
        <TableRow className="hover:bg-transparent">
          <TableHead className="pl-5">Bill</TableHead>
          <TableHead>Provider</TableHead>
          <TableHead>Bill month</TableHead>
          <TableHead className="text-right">Payable (PKR)</TableHead>
          <TableHead className="pl-8">Due date</TableHead>
          <TableHead className="pr-3">Status</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {cases.map((item) => (
          <TableRow
            key={item.id}
            className="h-13 cursor-pointer hover:bg-accent"
            onClick={() => navigate(`/cases/${item.id}`)}
          >
            <TableCell className="max-w-64 truncate pl-5 font-medium">
              <Link
                to={`/cases/${item.id}`}
                className="hover:underline"
                onClick={(event) => event.stopPropagation()}
              >
                {item.filename}
              </Link>
            </TableCell>
            <TableCell>{item.provider ?? '—'}</TableCell>
            <TableCell>{formatMonth(item.bill_month)}</TableCell>
            <TableCell className="text-right font-medium tabular-nums">
              {formatMoney(item.payable_within_due_date).replace('PKR ', '')}
            </TableCell>
            <TableCell className="pl-8 tabular-nums">
              {formatDate(item.due_date)}
            </TableCell>
            <TableCell className="pr-3">
              <CaseBadge state={item.state} status={item.status} />
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  )
}
