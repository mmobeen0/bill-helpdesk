import { Loader2, Upload } from 'lucide-react'
import { useRef, useState, type DragEvent } from 'react'
import { useNavigate } from 'react-router'
import { useUpload } from '@/hooks/use-cases'
import { cn } from '@/lib/utils'

const ACCEPT = '.png,.jpg,.jpeg,.webp,.bmp,.tif,.tiff,.pdf'

export const UploadDropzone = ({ className }: { className?: string }) => {
  const input = useRef<HTMLInputElement>(null)
  const [dragging, setDragging] = useState(false)
  const upload = useUpload()
  const navigate = useNavigate()

  const handleFiles = (files: FileList | null): void => {
    if (!files?.length || upload.isPending) return
    upload.mutate(Array.from(files), {
      onSuccess: ({ documents }) => {
        if (documents[0]) navigate(`/cases/${documents[0].id}`)
      },
    })
  }

  const handleDrop = (event: DragEvent): void => {
    event.preventDefault()
    setDragging(false)
    handleFiles(event.dataTransfer.files)
  }

  return (
    <>
      <button
        type="button"
        onClick={() => input.current?.click()}
        onDragOver={(event) => {
          event.preventDefault()
          setDragging(true)
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={handleDrop}
        disabled={upload.isPending}
        className={cn(
          'glass flex w-full items-center gap-4 rounded-3xl p-4 text-left transition-colors outline-none hover:bg-popover focus-visible:ring-2 focus-visible:ring-ring',
          dragging && 'bg-popover outline-2 outline-primary outline-dashed',
          className,
        )}
      >
        <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-primary text-primary-foreground">
          {upload.isPending ? (
            <Loader2 className="size-5 animate-spin" />
          ) : (
            <Upload className="size-5" />
          )}
        </span>
        <span>
          <span className="block font-semibold">
            {upload.isPending ? 'Uploading…' : 'Add bills'}
          </span>
          <span className="block text-sm text-muted-foreground">
            Drop images or PDFs, or click to browse
          </span>
        </span>
      </button>
      <input
        ref={input}
        type="file"
        multiple
        accept={ACCEPT}
        className="hidden"
        onChange={(event) => {
          handleFiles(event.target.files)
          event.target.value = ''
        }}
      />
    </>
  )
}
