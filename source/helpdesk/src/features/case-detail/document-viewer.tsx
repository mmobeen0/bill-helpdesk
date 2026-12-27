import {
  ChevronLeft,
  ChevronRight,
  ScanText,
  ZoomIn,
  ZoomOut,
} from 'lucide-react'
import { useEffect, useRef } from 'react'
import { useMotion } from '@/components/effects/use-motion'
import { Button } from '@/components/ui/button'
import { scrollWithin } from '@/features/case-detail/highlight'
import { pageImageUrl } from '@/lib/api'
import type { FieldLocation, OcrDocument } from '@/lib/types'
import { cn } from '@/lib/utils'

interface DocumentViewerProps {
  caseId: string
  filename: string
  version: string
  document: OcrDocument | undefined
  page: number
  /** Known before the text is, while a bill is being processed. */
  pageCount?: number
  scan: 'reading' | 'thinking' | null
  onPageChange: (page: number) => void
  zoom: number
  onZoomChange: (zoom: number) => void
  showRegions: boolean
  onShowRegionsChange: (show: boolean) => void
  activeBlock: number | null
  citedBlocks: number[]
  marks: FieldLocation[]
  onHoverBlock: (index: number | null) => void
  onSelectBlock: (index: number) => void
}

export const DocumentViewer = ({
  caseId,
  filename,
  version,
  document,
  page,
  pageCount,
  scan,
  onPageChange,
  zoom,
  onZoomChange,
  showRegions,
  onShowRegionsChange,
  activeBlock,
  citedBlocks,
  marks,
  onHoverBlock,
  onSelectBlock,
}: DocumentViewerProps) => {
  const scroller = useRef<HTMLDivElement>(null)
  const size = document?.pages[page - 1]
  const pages = document?.pages.length ?? pageCount ?? 1
  const motion = useMotion()
  const focus = activeBlock ?? citedBlocks[0] ?? null

  useEffect(() => {
    const container = scroller.current
    const box =
      container?.querySelector('[data-mark]') ??
      container?.querySelector(`[data-block="${focus}"]`)
    if (container && box) scrollWithin(container, box)
  }, [focus, page, marks])

  return (
    <div className="glass flex h-full flex-col overflow-hidden rounded-3xl">
      <div className="flex flex-wrap items-center gap-1 px-3 py-2">
        <p className="mr-auto min-w-0 truncate text-sm font-medium">Scanned bill</p>
        {pages > 1 && (
          <>
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label="Previous page"
              disabled={page <= 1}
              onClick={() => onPageChange(page - 1)}
            >
              <ChevronLeft />
            </Button>
            <span className="text-xs tabular-nums">
              {page} / {pages}
            </span>
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label="Next page"
              disabled={page >= pages}
              onClick={() => onPageChange(page + 1)}
            >
              <ChevronRight />
            </Button>
          </>
        )}
        <Button
          variant={showRegions ? 'secondary' : 'ghost'}
          size="sm"
          aria-pressed={showRegions}
          disabled={!document}
          onClick={() => onShowRegionsChange(!showRegions)}
        >
          <ScanText /> Regions
        </Button>
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label="Zoom out"
          disabled={zoom <= 1}
          onClick={() => onZoomChange(zoom - 0.25)}
        >
          <ZoomOut />
        </Button>
        <span className="w-10 text-center text-xs tabular-nums">
          {Math.round(zoom * 100)}%
        </span>
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label="Zoom in"
          disabled={zoom >= 3}
          onClick={() => onZoomChange(zoom + 0.25)}
        >
          <ZoomIn />
        </Button>
      </div>

      <div ref={scroller} className="mx-2 mb-2 min-h-0 flex-1 overflow-auto rounded-2xl bg-muted p-3">
        <div
          className="relative mx-auto overflow-hidden rounded-lg shadow-lg shadow-black/10"
          style={{ width: `${zoom * 100}%` }}
        >
          <img
            src={`${pageImageUrl(caseId, page)}&v=${version}`}
            alt={`Page ${page} of ${filename}`}
            className="block w-full rounded-sm bg-white"
          />
          {scan && motion && (
            <div aria-hidden="true" className="scan" data-kind={scan} />
          )}
          {document && size && (
            <svg
              viewBox={`0 0 ${size.width} ${size.height}`}
              preserveAspectRatio="none"
              className="absolute inset-0 size-full"
              aria-hidden="true"
            >
              {document.blocks.map((block, index) => {
                if (block.page !== page || !block.bbox) return null
                const [left, top, right, bottom] = block.bbox
                const active = index === activeBlock
                const cited = citedBlocks.includes(index)
                return (
                  <rect
                    key={index}
                    data-block={index}
                    x={left}
                    y={top}
                    width={right - left}
                    height={bottom - top}
                    rx={4}
                    vectorEffect="non-scaling-stroke"
                    className={cn(
                      'cursor-pointer fill-transparent stroke-transparent stroke-[1.5]',
                      showRegions && 'stroke-[#2563eb]/45',
                      cited && 'fill-[#7c3aed]/15 stroke-[#7c3aed] stroke-2',
                      active && 'fill-[#2563eb]/18 stroke-[#2563eb] stroke-2',
                    )}
                    onMouseEnter={() => onHoverBlock(index)}
                    onMouseLeave={() => onHoverBlock(null)}
                    onClick={() => onSelectBlock(index)}
                  />
                )
              })}
              {marks
                .filter((mark) => mark.page === page)
                .map(({ bbox: [left, top, right, bottom] }) => (
                  <rect
                    key={`${left}-${top}`}
                    data-mark=""
                    x={left - 6}
                    y={top - 4}
                    width={right - left + 12}
                    height={bottom - top + 8}
                    rx={5}
                    vectorEffect="non-scaling-stroke"
                    className="pointer-events-none fill-[#2563eb]/22 stroke-[#2563eb] stroke-[2.5]"
                  />
                ))}
            </svg>
          )}
        </div>
      </div>
    </div>
  )
}
