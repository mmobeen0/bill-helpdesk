import { create } from 'zustand'
import type { Level } from '@/lib/types'

interface ExportState {
  jobs: Partial<Record<Level, string>>
  setJob: (level: Level, jobId: string) => void
}

export const useExports = create<ExportState>()((set) => ({
  jobs: {},
  setJob: (level, jobId) =>
    set((state) => ({ jobs: { ...state.jobs, [level]: jobId } })),
}))
