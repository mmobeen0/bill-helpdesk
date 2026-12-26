import { Files, Search } from 'lucide-react'
import { useSearchParams } from 'react-router'
import { PageHeader } from '@/components/layout/page-header'
import { EmptyState, ErrorState } from '@/components/shared/states'
import { Input } from '@/components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { CaseTable } from '@/features/cases/case-table'
import {
  filterCases,
  statusOf,
  type SortKey,
  type StatusFilter,
} from '@/features/cases/filter-cases'
import { UploadDropzone } from '@/features/upload/upload-dropzone'
import { useCases } from '@/hooks/use-cases'
import { cn } from '@/lib/utils'

type Option = [value: string, label: string]

const STATUSES: [value: StatusFilter, label: string][] = [
  ['all', 'All'],
  ['review', 'Needs review'],
  ['ready', 'Ready'],
  ['pending', 'In progress'],
  ['failed', 'Failed'],
]
const PROVIDERS: Option[] = [
  ['all', 'All providers'],
  ['KE', 'K-Electric'],
  ['LESCO', 'LESCO'],
  ['IESCO', 'IESCO'],
]
const SORTS: Option[] = [
  ['newest', 'Newest first'],
  ['due', 'Due date'],
  ['amount', 'Highest amount'],
]

const Filter = ({
  label,
  value,
  options,
  onChange,
}: {
  label: string
  value: string
  options: Option[]
  onChange: (value: string) => void
}) => (
  <Select value={value} onValueChange={onChange}>
    <SelectTrigger aria-label={label} className="min-w-40 bg-card">
      <SelectValue />
    </SelectTrigger>
    <SelectContent>
      {options.map(([key, text]) => (
        <SelectItem key={key} value={key}>
          {text}
        </SelectItem>
      ))}
    </SelectContent>
  </Select>
)

export const CasesPage = () => {
  const { data, error, isPending, refetch } = useCases()
  const [params, setParams] = useSearchParams()
  const query = {
    search: params.get('q') ?? '',
    status: (params.get('status') ?? 'all') as StatusFilter,
    provider: params.get('provider') ?? 'all',
    sort: (params.get('sort') ?? 'newest') as SortKey,
  }

  const handleChange = (key: string, value: string): void =>
    setParams(
      (current) => {
        if (value && value !== 'all') current.set(key, value)
        else current.delete(key)
        return current
      },
      { replace: true },
    )

  const visible = filterCases(data ?? [], query)

  return (
    <>
      <PageHeader
        title="Bills"
        description="Open a bill to check it and reply to the customer."
        actions={<UploadDropzone className="max-w-md" />}
      />
      <div role="group" aria-label="Status" className="glass mb-3 flex w-fit max-w-full flex-wrap gap-1 rounded-3xl p-1">
        {STATUSES.map(([value, label]) => (
          <button
            key={value}
            type="button"
            aria-pressed={query.status === value}
            onClick={() => handleChange('status', value)}
            className={cn(
              'rounded-full px-3.5 py-1.5 text-sm font-medium outline-none focus-visible:ring-2 focus-visible:ring-ring',
              query.status === value
                ? 'bg-popover shadow-sm'
                : 'text-muted-foreground hover:text-foreground',
            )}
          >
            {label}
            <span className="ml-2 text-sm tabular-nums opacity-70">
              {value === 'all'
                ? (data?.length ?? 0)
                : (data ?? []).filter((item) => statusOf(item) === value).length}
            </span>
          </button>
        ))}
      </div>
      <div className="mb-3 flex flex-wrap gap-2">
        <div className="relative min-w-52 flex-1">
          <Search className="absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={query.search}
            onChange={(event) => handleChange('q', event.target.value)}
            placeholder="Search by file name"
            aria-label="Search by file name"
            className="bg-card pl-8"
          />
        </div>
        <Filter
          label="Provider"
          value={query.provider}
          options={PROVIDERS}
          onChange={(value) => handleChange('provider', value)}
        />
        <Filter
          label="Sort"
          value={query.sort}
          options={SORTS}
          onChange={(value) => handleChange('sort', value)}
        />
      </div>
      <div className="overflow-hidden glass rounded-3xl">
        {error && !data ? (
          <ErrorState error={error} onRetry={refetch} />
        ) : isPending ? (
          <div className="space-y-2 p-4">
            {Array.from({ length: 5 }, (_, index) => (
              <Skeleton key={index} className="h-9" />
            ))}
          </div>
        ) : visible.length === 0 ? (
          <EmptyState
            icon={Files}
            title={data?.length ? 'No matching cases' : 'No cases yet'}
            description={
              data?.length
                ? 'Change the search or filters.'
                : 'Upload a bill above to create the first case.'
            }
          />
        ) : (
          <CaseTable cases={visible} />
        )}
      </div>
    </>
  )
}
