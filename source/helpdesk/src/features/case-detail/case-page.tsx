import { ArrowLeft, CircleAlert } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { Link, useParams } from 'react-router'
import { CaseBadge } from '@/components/shared/badges'
import { EmptyState, ErrorState } from '@/components/shared/states'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Skeleton } from '@/components/ui/skeleton'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { AskTab } from '@/features/case-detail/ask-tab'
import { BillStub } from '@/features/case-detail/bill-stub'
import { CaseActions } from '@/features/case-detail/case-actions'
import { ChecksTab } from '@/features/case-detail/checks-tab'
import { DetailsTab } from '@/features/case-detail/details-tab'
import { DocumentViewer } from '@/features/case-detail/document-viewer'
import { HistoryTab } from '@/features/case-detail/history-tab'
import { blocksForSpans } from '@/features/case-detail/highlight'
import { locator } from '@/features/case-detail/locate'
import { ProcessingPanel } from '@/features/case-detail/processing-panel'
import { STEPS, progressView } from '@/features/case-detail/processing-steps'
import { TextTab } from '@/features/case-detail/text-tab'
import {
  isPending,
  useCase,
  useCaseText,
  useLocations,
} from '@/hooks/use-cases'
import type { FieldLocation, GroundingSpan } from '@/lib/types'
import { cn } from '@/lib/utils'

const NO_MARKS: FieldLocation[] = []
const PANEL_HEIGHT = 'h-[70svh] lg:h-[calc(100svh-1.5rem)]'
/** How long the finished checklist stays before the results replace it. */
const DONE_HOLD_MS = 1600

const Workspace = ({ caseId }: { caseId: string }) => {
  const { data, error, refetch } = useCase(caseId)
  const busy = isPending(data?.state)
  const { data: document } = useCaseText(caseId, data !== undefined && !busy)

  const locations = useLocations(caseId, data?.state === 'done')
  const [field, setField] = useState<string | null>(null)

  const [tab, setTab] = useState('details')
  const [page, setPage] = useState(1)
  const [zoom, setZoom] = useState(1)
  const [regions, setRegions] = useState(false)
  const [hovered, setHovered] = useState<number | null>(null)
  const [selected, setSelected] = useState<number | null>(null)
  const [spans, setSpans] = useState<GroundingSpan[]>([])
  const citedBlocks = useMemo(
    () => blocksForSpans(document?.blocks ?? [], spans),
    [document, spans],
  )

  // Set while processing is being watched, to show it completing.
  const [watching, setWatching] = useState(false)
  if (busy && !watching) setWatching(true)
  useEffect(() => {
    if (!watching || busy) return
    const timer = setTimeout(() => setWatching(false), DONE_HOLD_MS)
    return () => clearTimeout(timer)
  }, [watching, busy])

  if (error && !data) return <ErrorState error={error} onRetry={refetch} />
  if (!data) return <Skeleton className="h-[70svh]" />

  const handleTab = (next: string): void => {
    setTab(next)
    setRegions(next === 'text')
  }
  const handleSelectBlock = (index: number): void => {
    setSelected(index)
    setPage(document?.blocks[index]?.page ?? 1)
  }
  const handleImageSelect = (index: number): void => {
    setSelected(index)
    handleTab('text')
  }
  const handleShowSources = (next: GroundingSpan[], openText: boolean): void => {
    setSpans(next)
    setSelected(null)
    setPage(next[0]?.page ?? 1)
    if (openText) handleTab('text')
  }

  const marks = (field && locations.data?.[field]) || NO_MARKS
  const locate = locator(locations.data, (key) => {
    setField(key)
    const first = key ? locations.data?.[key]?.[0] : undefined
    if (first) setPage(first.page)
  })

  const record = data.record
  const showProgress = busy || (watching && data.state === 'done')
  const stage = busy ? data.progress?.stage : undefined
  const failedStep =
    data.state === 'failed' && data.progress
      ? STEPS[progressView('processing', data.progress, 0).step]
      : undefined
  const activeBlock = hovered ?? selected

  return (
    <>
      <Link
        to="/cases"
        className="mb-2 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="size-4" /> All bills
      </Link>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 flex-wrap items-center gap-3">
          <h1 className="truncate text-2xl font-semibold tracking-tight">
            {data.filename}
          </h1>
          <CaseBadge state={data.state} status={data.status} />
        </div>
        <CaseActions caseId={caseId} filename={data.filename} busy={busy} />
      </div>

      {data.error && (
        <Alert variant="destructive" className="mb-4">
          <CircleAlert />
          <AlertTitle>
            {failedStep
              ? `It stopped while ${failedStep.failed}`
              : 'This bill could not be processed'}
          </AlertTitle>
          <AlertDescription>{data.error.message}</AlertDescription>
        </Alert>
      )}

      <div className="grid items-start gap-4 lg:grid-cols-2 lg:gap-5">
        <div className={`min-w-0 lg:sticky lg:top-3 ${PANEL_HEIGHT}`}>
          <DocumentViewer
            caseId={caseId}
            filename={data.filename}
            version={busy ? 'original' : data.state}
            document={document}
            page={stage === 'reading' ? (data.progress?.page ?? page) : page}
            pageCount={data.progress?.pages}
            scan={
              stage === 'reading' ? 'reading' : busy && stage ? 'thinking' : null
            }
            onPageChange={setPage}
            zoom={zoom}
            onZoomChange={setZoom}
            showRegions={regions}
            onShowRegionsChange={setRegions}
            activeBlock={activeBlock}
            citedBlocks={citedBlocks}
            marks={marks}
            onHoverBlock={setHovered}
            onSelectBlock={handleImageSelect}
          />
        </div>

        <div className={cn('min-w-0', showProgress && 'max-lg:order-first')}>
          {showProgress ? (
            <ProcessingPanel item={data} />
          ) : (
            <div className="animate-in duration-700 fade-in slide-in-from-bottom-3">
              {record && <BillStub bill={record.level1} locate={locate} />}
              <Tabs value={tab} onValueChange={handleTab} className="gap-5">
              <TabsList className="glass h-11! w-full rounded-full p-1 [&_[data-slot=tabs-trigger]]:rounded-full">
                <TabsTrigger value="details">Details</TabsTrigger>
                <TabsTrigger value="checks">Bill check</TabsTrigger>
                <TabsTrigger value="history">History</TabsTrigger>
                <TabsTrigger value="text">Text</TabsTrigger>
                <TabsTrigger value="ask">Ask</TabsTrigger>
              </TabsList>

                <TabsContent value="text" className={PANEL_HEIGHT}>
                  <TextTab
                    document={document}
                    spans={spans}
                    activeBlock={activeBlock}
                    onHoverBlock={setHovered}
                    onSelectBlock={handleSelectBlock}
                  />
                </TabsContent>
                {record ? (
                  <>
                    <TabsContent value="details" className="glass rounded-3xl p-5">
                      <p className="mb-4 text-muted-foreground" role="status">
                        {locations.isFetching
                          ? 'Finding the values on the bill…'
                          : locations.error
                            ? `Values can’t be highlighted: ${locations.error.message}`
                            : 'Hover a value to see where it is printed on the bill.'}
                      </p>
                      <DetailsTab
                        bill={record.level1}
                        supplement={record.supplement}
                        locate={locate}
                      />
                    </TabsContent>
                    <TabsContent value="checks">
                      <ChecksTab checks={data.checks} />
                    </TabsContent>
                    <TabsContent value="history">
                      <HistoryTab bill={record.level1} supplement={record.supplement} />
                    </TabsContent>
                    <TabsContent value="ask">
                      <AskTab caseId={caseId} onShowSources={handleShowSources} />
                    </TabsContent>
                  </>
                ) : (
                  tab !== 'text' && (
                    <div className="glass rounded-3xl">
                      <EmptyState
                        icon={CircleAlert}
                        title="No values were extracted"
                        description="Reprocess the bill, or delete it and upload a clearer image."
                      />
                    </div>
                  )
                )}
              </Tabs>
            </div>
          )}
        </div>
      </div>
    </>
  )
}

export const CasePage = () => {
  const { caseId = '' } = useParams()
  return <Workspace key={caseId} caseId={caseId} />
}
