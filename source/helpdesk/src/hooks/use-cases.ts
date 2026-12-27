import {
  useMutation,
  useQueries,
  useQuery,
  useQueryClient,
  type UseMutationResult,
  type UseQueryResult,
} from '@tanstack/react-query'
import { toast } from 'sonner'
import { api } from '@/lib/api'
import type {
  Case,
  CaseSummary,
  Health,
  Locations,
  OcrDocument,
  ProcessingState,
  UploadResult,
} from '@/lib/types'

const POLL_MS = 2_000

export const isPending = (state: ProcessingState | undefined): boolean =>
  state === 'queued' || state === 'processing'

export const useHealth = (): UseQueryResult<Health> =>
  useQuery({ queryKey: ['health'], queryFn: api.health, refetchInterval: 15_000 })

export const useCases = (): UseQueryResult<CaseSummary[]> =>
  useQuery({
    queryKey: ['cases'],
    queryFn: api.cases,
    refetchInterval: (query) =>
      query.state.data?.some((item) => isPending(item.state)) ? POLL_MS : false,
  })

export const useCase = (id: string): UseQueryResult<Case> =>
  useQuery({
    queryKey: ['case', id],
    queryFn: () => api.case(id),
    // Faster than the list, so that each processing step is seen.
    refetchInterval: (query) =>
      isPending(query.state.data?.state) ? POLL_MS / 2 : false,
  })

export const useCaseText = (
  id: string,
  enabled: boolean,
): UseQueryResult<OcrDocument> =>
  useQuery({
    queryKey: ['text', id],
    queryFn: () => api.text(id),
    enabled,
    retry: false,
  })

export const useLocations = (
  id: string,
  enabled: boolean,
): UseQueryResult<Locations> =>
  useQuery({
    queryKey: ['locations', id],
    queryFn: () => api.locations(id),
    enabled,
    staleTime: Infinity,
  })

export const useUpload = (): UseMutationResult<UploadResult, Error, File[]> => {
  const client = useQueryClient()
  return useMutation({
    mutationFn: api.upload,
    onSuccess: ({ documents, errors }) => {
      client.invalidateQueries({ queryKey: ['cases'] })
      documents.forEach((item) => {
        // Dropped, not refetched: a re-upload must not flash the old result.
        client.removeQueries({ queryKey: ['case', item.id] })
        client.removeQueries({ queryKey: ['text', item.id] })
        client.removeQueries({ queryKey: ['locations', item.id] })
      })
      if (documents.length > 0) {
        const noun = documents.length === 1 ? 'bill' : 'bills'
        toast.success(`${documents.length} ${noun} uploaded and queued`)
      }
      errors.forEach((error) =>
        toast.error(error.filename, { description: error.message }),
      )
    },
    onError: (error) =>
      toast.error('Upload failed', { description: error.message }),
  })
}

/** Full cases, for showing why each one was flagged. */
export const useCaseDetails = (ids: string[]): Map<string, Case> =>
  useQueries({
    queries: ids.map((id) => ({
      queryKey: ['case', id],
      queryFn: () => api.case(id),
    })),
    combine: (results) =>
      new Map(
        results.flatMap((result) =>
          result.data ? [[result.data.id, result.data] as const] : [],
        ),
      ),
  })
