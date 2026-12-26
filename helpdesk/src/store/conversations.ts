import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import type { GroundingSpan } from '@/lib/types'

export interface Exchange {
  id: string
  question: string
  answer: string
  grounding: GroundingSpan[]
  draft?: string
}

interface ConversationState {
  byCase: Record<string, Exchange[]>
  add: (caseId: string, exchange: Exchange) => void
  setDraft: (caseId: string, exchangeId: string, draft: string) => void
  clear: (caseId: string) => void
}

export const useConversations = create<ConversationState>()(
  persist(
    (set) => ({
      byCase: {},
      add: (caseId, exchange) =>
        set((state) => ({
          byCase: {
            ...state.byCase,
            [caseId]: [exchange, ...(state.byCase[caseId] ?? [])],
          },
        })),
      setDraft: (caseId, exchangeId, draft) =>
        set((state) => ({
          byCase: {
            ...state.byCase,
            [caseId]: (state.byCase[caseId] ?? []).map((item) =>
              item.id === exchangeId ? { ...item, draft } : item,
            ),
          },
        })),
      clear: (caseId) =>
        set((state) => {
          const byCase = { ...state.byCase }
          delete byCase[caseId]
          return { byCase }
        }),
    }),
    { name: 'helpdesk-conversations' },
  ),
)
