import { Check, Loader2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Progress } from '@/components/ui/progress'
import { progressView, STEPS } from '@/features/case-detail/processing-steps'
import { useCases, useHealth } from '@/hooks/use-cases'
import type { Case } from '@/lib/types'
import { cn } from '@/lib/utils'

const TICK_MS = 250

const useNow = (): number => {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), TICK_MS)
    return () => clearInterval(timer)
  }, [])
  return now
}

export const ProcessingPanel = ({ item }: { item: Case }) => {
  const now = useNow()
  const { data: health } = useHealth()
  const { data: cases } = useCases()
  const { step, percent } = progressView(item.state, item.progress, now)
  const done = item.state === 'done'
  const queued = item.state === 'queued'
  const ahead = cases?.some(
    (other) => other.id !== item.id && other.state === 'processing',
  )
  const pages = item.progress?.pages ?? 1

  const detail = (index: number): string => {
    if (queued) {
      return ahead
        ? 'Another bill is being read first. Yours is next in line.'
        : 'About to start.'
    }
    if (index === 1 && health && !health.ocr_loaded) {
      return 'Starting up the reader for the first time. This can take a minute.'
    }
    if (index === 1 && pages > 1) {
      return `Reading page ${item.progress?.page} of ${pages}, line by line.`
    }
    return STEPS[index].active
  }

  return (
    <section className="glass animate-in rounded-3xl p-6 duration-500 fade-in slide-in-from-bottom-3">
      <div className="mb-1 flex items-baseline justify-between gap-3">
        <h2 className="text-xl font-semibold tracking-tight" aria-live="polite">
          {done ? 'All done' : 'Working on your bill'}
        </h2>
        <span className="text-sm text-muted-foreground tabular-nums">
          {Math.round(percent)}%
        </span>
      </div>
      <p className="mb-4 text-sm text-muted-foreground">
        {done
          ? 'Here’s what we found.'
          : 'You can leave this page. The work carries on without you.'}
      </p>
      <Progress
        value={percent}
        aria-label="Processing progress"
        className="h-2 [&_[data-slot=progress-indicator]]:duration-300 [&_[data-slot=progress-indicator]]:ease-linear"
      />

      <ol className="mt-6">
        {STEPS.map(({ title }, index) => {
          const finished = index < step
          const current = index === step
          return (
            <li
              key={title}
              aria-current={current ? 'step' : undefined}
              className="relative flex gap-4 pb-6 last:pb-0"
            >
              {index < STEPS.length - 1 && (
                <span
                  aria-hidden="true"
                  className="absolute top-8 bottom-0 left-4 w-px -translate-x-1/2 bg-border"
                >
                  <span
                    className={cn(
                      'block h-full origin-top bg-primary transition-transform duration-700',
                      finished ? 'scale-y-100' : 'scale-y-0',
                    )}
                  />
                </span>
              )}
              <span
                className={cn(
                  'grid size-8 shrink-0 place-items-center rounded-full border text-muted-foreground transition-colors duration-500',
                  finished && 'border-primary bg-primary text-primary-foreground',
                  current && 'border-primary text-primary',
                )}
              >
                {finished ? (
                  <Check className="size-4 animate-in duration-300 zoom-in-50" />
                ) : current ? (
                  <Loader2 className="size-4 motion-safe:animate-spin" />
                ) : (
                  <span className="size-1.5 rounded-full bg-current opacity-50" />
                )}
              </span>
              <div className="min-w-0 pt-1">
                <p
                  className={cn(
                    'font-medium transition-colors duration-500',
                    !finished && !current && 'text-muted-foreground',
                  )}
                >
                  {current && queued ? 'Waiting for its turn' : title}
                  <span className="sr-only">
                    {finished ? ', done' : current ? ', in progress' : ''}
                  </span>
                </p>
                {current && (
                  <p className="mt-1 animate-in text-sm text-muted-foreground duration-500 fade-in slide-in-from-top-1">
                    {detail(index)}
                  </p>
                )}
              </div>
            </li>
          )
        })}
      </ol>
    </section>
  )
}
