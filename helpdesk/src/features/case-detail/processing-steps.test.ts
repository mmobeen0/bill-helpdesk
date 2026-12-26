import { describe, expect, it } from 'vitest'
import { progressView, STEPS } from '@/features/case-detail/processing-steps'
import type { Progress } from '@/lib/types'

const START = Date.parse('2026-01-01T00:00:00Z')

const at = (stage: Progress['stage'], page = 1, pages = 1): Progress => ({
  stage,
  page,
  pages,
  since: '2026-01-01T00:00:00Z',
})

describe('progressView', () => {
  it('never moves backwards from one step or page to the next', () => {
    const late = START + 3_600_000
    const percents = [
      progressView('queued', null, START),
      progressView('processing', at('reading', 1, 2), START),
      progressView('processing', at('reading', 1, 2), late),
      progressView('processing', at('reading', 2, 2), START),
      progressView('processing', at('reading', 2, 2), late),
      progressView('processing', at('extracting'), START),
      progressView('processing', at('extracting'), late),
      progressView('processing', at('checking'), START),
      progressView('done', null, START),
    ].map((view) => view.percent)

    expect(percents).toEqual([...percents].sort((a, b) => a - b))
    expect(percents.at(-1)).toBe(100)
  })

  it('finishes every step only when done', () => {
    expect(progressView('processing', at('checking'), START).step).toBe(3)
    expect(progressView('done', null, START).step).toBe(STEPS.length)
  })
})
