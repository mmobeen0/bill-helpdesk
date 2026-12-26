import type { GroundingSpan, OcrBlock } from '@/lib/types'

export interface Segment {
  text: string
  cited: boolean
}

/**
 * Split one block into plain and cited runs. Offsets come from Python, so they
 * count code points, not UTF-16 units.
 */
export const segmentBlock = (
  documentChars: string[],
  block: Pick<OcrBlock, 'start' | 'end'>,
  spans: Pick<GroundingSpan, 'start' | 'end'>[],
): Segment[] => {
  const segments: Segment[] = []
  const slice = (from: number, to: number, cited: boolean): void => {
    if (to > from) {
      segments.push({ text: documentChars.slice(from, to).join(''), cited })
    }
  }
  let cursor = block.start
  spans
    .filter((span) => span.start < block.end && span.end > block.start)
    .sort((a, b) => a.start - b.start)
    .forEach((span) => {
      const from = Math.max(span.start, cursor)
      const to = Math.min(span.end, block.end)
      if (to <= from) return
      slice(cursor, from, false)
      slice(from, to, true)
      cursor = to
    })
  slice(cursor, block.end, false)
  return segments
}

export const blocksForSpans = (
  blocks: OcrBlock[],
  spans: Pick<GroundingSpan, 'start' | 'end'>[],
): number[] =>
  blocks.flatMap((block, index) =>
    spans.some((span) => span.start < block.end && span.end > block.start)
      ? [index]
      : [],
  )

/** Scroll a panel to one of its children without moving the whole page. */
export const scrollWithin = (container: Element, child: Element): void => {
  const outer = container.getBoundingClientRect()
  const inner = child.getBoundingClientRect()
  const hidden = inner.top < outer.top || inner.bottom > outer.bottom
  if (!hidden) return
  container.scrollBy({
    top: inner.top - outer.top - (outer.height - inner.height) / 2,
    behavior: 'smooth',
  })
}
