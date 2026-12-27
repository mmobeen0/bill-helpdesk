import { useMutation, useQueryClient } from '@tanstack/react-query'
import { RefreshCw, Trash2 } from 'lucide-react'
import { useNavigate } from 'react-router'
import { toast } from 'sonner'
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
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { api } from '@/lib/api'
import { useConversations } from '@/store/conversations'

export const CaseActions = ({
  caseId,
  filename,
  busy,
}: {
  caseId: string
  filename: string
  busy: boolean
}) => {
  const client = useQueryClient()
  const navigate = useNavigate()
  const clear = useConversations((state) => state.clear)

  const reprocess = useMutation({
    mutationFn: (useCache: boolean) => api.reprocess(caseId, useCache),
    onSuccess: () => {
      clear(caseId)
      client.removeQueries({ queryKey: ['text', caseId] })
      client.removeQueries({ queryKey: ['locations', caseId] })
      client.invalidateQueries({ queryKey: ['case', caseId] })
      client.invalidateQueries({ queryKey: ['cases'] })
    },
    onError: (error) => toast.error('Could not reprocess', { description: error.message }),
  })

  const remove = useMutation({
    mutationFn: () => api.remove(caseId),
    onSuccess: () => {
      clear(caseId)
      client.invalidateQueries({ queryKey: ['cases'] })
      navigate('/cases')
      toast.success(`${filename} deleted`)
    },
    onError: (error) => toast.error('Could not delete', { description: error.message }),
  })

  return (
    <div className="flex gap-2">
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="outline" disabled={busy || reprocess.isPending}>
            <RefreshCw /> Reprocess
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-60">
          <DropdownMenuItem onSelect={() => reprocess.mutate(true)}>
            Extract values again
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => reprocess.mutate(false)}>
            Repeat OCR and extraction
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <AlertDialog>
        <AlertDialogTrigger asChild>
          <Button variant="destructive" size="icon" aria-label="Delete case" disabled={busy}>
            <Trash2 />
          </Button>
        </AlertDialogTrigger>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this case?</AlertDialogTitle>
            <AlertDialogDescription>
              {filename} and everything read from it will be removed.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction variant="destructive" onClick={() => remove.mutate()}>
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
