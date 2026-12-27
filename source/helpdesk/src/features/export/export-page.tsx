import { useMutation, useQuery } from '@tanstack/react-query'
import { CircleCheck, Download, Loader2, Play, TriangleAlert } from 'lucide-react'
import { toast } from 'sonner'
import { PageHeader } from '@/components/layout/page-header'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import { Progress } from '@/components/ui/progress'
import { api } from '@/lib/api'
import type { BatchJob, Level } from '@/lib/types'
import { useExports } from '@/store/exports'

const LEVELS: { level: Level; title: string; description: string }[] = [
  { level: 'level1', title: 'Level 1: extracted values', description: 'One JSON object per bill in level1.csv.' },
  { level: 'level2', title: 'Level 2: customer answers', description: 'Answers to each template question in level2.csv.' },
]

const isActive = (job: BatchJob | undefined): boolean =>
  job?.state === 'queued' || job?.state === 'running'

const JobStatus = ({ job }: { job: BatchJob }) => {
  const failed = Object.entries(job.failed)
  if (isActive(job)) {
    return (
      <div className="space-y-2" role="status">
        <p className="text-sm text-muted-foreground">
          {job.total ? `${job.done} of ${job.total} bills done` : 'Starting…'}
        </p>
        <Progress value={job.total ? (job.done / job.total) * 100 : 0} />
      </div>
    )
  }
  if (job.state === 'done') {
    return (
      <Alert>
        <CircleCheck />
        <AlertTitle>Generated {job.total} bills</AlertTitle>
      </Alert>
    )
  }
  return (
    <Alert variant="destructive">
      <TriangleAlert />
      <AlertTitle>The run did not complete cleanly</AlertTitle>
      <AlertDescription>
        {job.error && <p>{job.error}</p>}
        {failed.map(([bill, message]) => (
          <p key={bill}>
            <strong>{bill}</strong>: {message}
          </p>
        ))}
      </AlertDescription>
    </Alert>
  )
}

const ExportCard = ({
  level,
  title,
  description,
}: (typeof LEVELS)[number]) => {
  const jobId = useExports((state) => state.jobs[level])
  const setJob = useExports((state) => state.setJob)

  const { data: job } = useQuery({
    queryKey: ['batch', jobId],
    queryFn: () => api.batchJob(jobId ?? ''),
    enabled: jobId !== undefined,
    refetchInterval: (query) =>
      !query.state.data || isActive(query.state.data) ? 1_500 : false,
  })

  const start = useMutation({
    mutationFn: () => api.startBatch(level),
    onSuccess: (next) => setJob(level, next.id),
    onError: (error) => toast.error('Could not start', { description: error.message }),
  })

  const download = useMutation({
    mutationFn: () => api.downloadCsv(level),
    onSuccess: (blob) => {
      const link = document.createElement('a')
      link.href = URL.createObjectURL(blob)
      link.download = `${level}.csv`
      link.click()
      URL.revokeObjectURL(link.href)
    },
    onError: (error) => toast.error('Could not download', { description: error.message }),
  })

  const running = start.isPending || isActive(job)

  return (
    <section className="glass grid content-start gap-5 rounded-3xl p-6">
      <div>
        <h2 className="text-lg font-semibold">{title}</h2>
        <p className="text-muted-foreground">{description}</p>
      </div>
      <div className="space-y-4">
        <div className="flex flex-wrap gap-2">
          <AlertDialog>
            <AlertDialogTrigger asChild>
              <Button disabled={running}>
                {running ? <Loader2 className="animate-spin" /> : <Play />}
                Generate
              </Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Regenerate {level}.csv?</AlertDialogTitle>
                <AlertDialogDescription>
                  The current file is cleared and rebuilt from the test bills.
                  This uses your model request quota.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Cancel</AlertDialogCancel>
                <AlertDialogAction onClick={() => start.mutate()}>Generate</AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
          <Button variant="outline" disabled={running || download.isPending} onClick={() => download.mutate()}>
            <Download /> Download {level}.csv
          </Button>
        </div>
        {job && <JobStatus job={job} />}
      </div>
    </section>
  )
}

export const ExportPage = () => (
  <>
    <PageHeader
      title="CSV export"
      description="Run the same extraction and answering logic over the whole bills folder."
    />
    <div className="grid items-start gap-4 xl:grid-cols-2">
      {LEVELS.map((item) => (
        <ExportCard key={item.level} {...item} />
      ))}
    </div>
  </>
)
