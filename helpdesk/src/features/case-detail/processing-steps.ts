import type { ProcessingState, Progress } from '@/lib/types'

export const STEPS = [
  {
    title: 'Bill received',
    active: 'Saving your file.',
    failed: 'receiving the file',
  },
  {
    title: 'Reading the page',
    active:
      'Going through the bill line by line, like a very careful reader. This is usually the longest step.',
    failed: 'reading the page',
  },
  {
    title: 'Understanding the numbers',
    active: 'An AI model is picking out the charges, taxes, dates and readings.',
    failed: 'understanding the numbers',
  },
  {
    title: 'Double-checking the maths',
    active: 'Adding everything up and comparing it with what’s printed.',
    failed: 'checking the maths',
  },
]

const STAGE_STEP = { reading: 1, extracting: 2, checking: 3 }

/** Creeps towards 1 without getting there, as the true duration is unknown. */
const ease = (seconds: number, typical: number): number =>
  Math.min(0.95, 1 - Math.exp(-Math.max(0, seconds) / typical))

export interface ProgressView {
  /** Index into `STEPS`; its length once everything is finished. */
  step: number
  percent: number
}

export const progressView = (
  state: ProcessingState,
  progress: Progress | null | undefined,
  now: number,
): ProgressView => {
  if (state === 'done') return { step: STEPS.length, percent: 100 }
  if (!progress) return { step: 1, percent: state === 'queued' ? 6 : 10 }

  const step = STAGE_STEP[progress.stage]
  const seconds = (now - Date.parse(progress.since)) / 1000
  if (progress.stage === 'reading') {
    const share = 60 / progress.pages
    const start = 10 + share * (progress.page - 1)
    return { step, percent: start + share * ease(seconds, 25) }
  }
  if (progress.stage === 'extracting') {
    return { step, percent: 70 + 25 * ease(seconds, 8) }
  }
  return { step, percent: 96 }
}
