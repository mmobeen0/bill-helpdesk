import type {
  AskResponse,
  BatchJob,
  Case,
  CaseSummary,
  ErrorInfo,
  Health,
  Level,
  Locations,
  OcrDocument,
  UploadResult,
} from '@/lib/types'

const BASE = '/api/v1'
const OFFLINE = 'Can’t reach the server. Check that the backend is running.'

export class ApiError extends Error {
  readonly code: string
  readonly status: number

  constructor(code: string, message: string, status: number) {
    super(message)
    this.code = code
    this.status = status
  }
}

const isErrorInfo = (body: unknown): body is ErrorInfo =>
  typeof body === 'object' && body !== null && 'code' in body && 'message' in body

const send = async (path: string, init?: RequestInit): Promise<Response> => {
  let response: Response
  try {
    response = await fetch(`${BASE}${path}`, init)
  } catch {
    throw new ApiError('offline', OFFLINE, 0)
  }
  if (response.ok) return response
  const body: unknown = await response.json().catch(() => null)
  if (isErrorInfo(body)) {
    throw new ApiError(body.code, body.message, response.status)
  }
  throw new ApiError('offline', OFFLINE, response.status)
}

const request = async <T>(path: string, init?: RequestInit): Promise<T> =>
  (await send(path, init)).json() as Promise<T>

const postJson = <T>(path: string, body: object): Promise<T> =>
  request<T>(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })

export const pageImageUrl = (id: string, page: number): string =>
  `${BASE}/documents/${id}/file?page=${page}`

export const api = {
  health: (): Promise<Health> => request('/health'),
  cases: (): Promise<CaseSummary[]> => request('/documents'),
  case: (id: string): Promise<Case> => request(`/documents/${id}`),
  text: (id: string): Promise<OcrDocument> => request(`/documents/${id}/text`),
  locations: (id: string): Promise<Locations> =>
    request(`/documents/${id}/locations`),
  upload: (files: File[]): Promise<UploadResult> => {
    const form = new FormData()
    files.forEach((file) => form.append('files', file))
    return request('/documents', { method: 'POST', body: form })
  },
  ask: (id: string, question: string): Promise<AskResponse> =>
    postJson(`/documents/${id}/ask`, { question }),
  draft: (id: string, question: string, answer: string): Promise<{ message: string }> =>
    postJson(`/documents/${id}/draft-reply`, { question, answer }),
  reprocess: (id: string, useCache: boolean): Promise<CaseSummary> =>
    request(`/documents/${id}/reprocess?use_cache=${useCache}`, { method: 'POST' }),
  remove: async (id: string): Promise<void> => {
    await send(`/documents/${id}`, { method: 'DELETE' })
  },
  startBatch: (level: Level): Promise<BatchJob> =>
    request(`/batch/${level}`, { method: 'POST' }),
  batchJob: (jobId: string): Promise<BatchJob> => request(`/batch/jobs/${jobId}`),
  downloadCsv: async (level: Level): Promise<Blob> =>
    (await send(`/batch/${level}/download`)).blob(),
}
