import { Copy, FileText } from 'lucide-react'
import { useEffect, useRef } from 'react'
import { toast } from 'sonner'
import { EmptyState } from '@/components/shared/states'
import { Button } from '@/components/ui/button'
import { scrollWithin, segmentBlock } from '@/features/case-detail/highlight'
import { humanize } from '@/lib/format'
import type { GroundingSpan, OcrDocument } from '@/lib/types'
import { cn } from '@/lib/utils'

interface TextTabProps {
  document: OcrDocument | undefined
  spans: GroundingSpan[]
  activeBlock: number | null
  onHoverBlock: (index: number | null) => void
  onSelectBlock: (index: number) => void
}

export const TextTab = ({
  document,
  spans,
  activeBlock,
  onHoverBlock,
  onSelectBlock,
}: TextTabProps) => {
  const scroller = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const container = scroller.current
    const target =
      container?.querySelector(`[data-block="${activeBlock}"]`) ??
      container?.querySelector('mark')
    if (container && target) scrollWithin(container, target)
  }, [activeBlock, spans])

  if (!document) {
    return (
      <div className="glass rounded-3xl">
        <EmptyState icon={FileText} title="No text has been read yet" />
      </div>
    )
  }

  const chars = Array.from(document.text)
  const handleCopy = async (): Promise<void> => {
    await navigator.clipboard.writeText(document.text)
    toast.success('Document text copied')
  }

  return (
    <div className="flex h-full flex-col glass rounded-3xl">
      <div className="flex items-center gap-2 border-b px-3 py-2">
        <p className="mr-auto text-xs text-muted-foreground">
          Hover a passage to find it on the bill, or click a region on the bill.
        </p>
        <Button variant="ghost" size="sm" onClick={handleCopy}>
          <Copy /> Copy
        </Button>
      </div>
      <div ref={scroller} className="min-h-0 flex-1 space-y-1 overflow-auto p-2">
        {document.blocks.map((block, index) => (
          <div
            key={index}
            data-block={index}
            tabIndex={0}
            onMouseEnter={() => onHoverBlock(index)}
            onMouseLeave={() => onHoverBlock(null)}
            onFocus={() => onSelectBlock(index)}
            onClick={() => onSelectBlock(index)}
            className={cn(
              'cursor-pointer rounded-md border-l-2 border-transparent px-3 py-1.5 outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring',
              index === activeBlock && 'border-primary bg-accent hover:bg-accent',
            )}
          >
            <span className="text-xs text-muted-foreground">
              {humanize(block.label)}
              {document.pages.length > 1 && `, page ${block.page}`}
            </span>
            <p dir="auto" className="text-[13px] leading-relaxed break-words whitespace-pre-wrap">
              {segmentBlock(chars, block, spans).map((segment, part) =>
                segment.cited ? (
                  <mark key={part} className="rounded-sm bg-primary/20 text-foreground">
                    {segment.text}
                  </mark>
                ) : (
                  segment.text
                ),
              )}
            </p>
          </div>
        ))}
      </div>
    </div>
  )
}
