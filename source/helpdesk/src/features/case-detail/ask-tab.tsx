import { useMutation } from '@tanstack/react-query'
import { Copy, Loader2, MapPin, MessageSquareText, PenLine, Send } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { api } from '@/lib/api'
import type { GroundingSpan } from '@/lib/types'
import { useConversations, type Exchange } from '@/store/conversations'

const SUGGESTIONS = [
  'Why is my bill so high?',
  'What happens if I pay late?',
  'How does my usage compare with last year?',
  'Roughly what does each unit cost me?',
]

interface AnswerCardProps {
  caseId: string
  exchange: Exchange
  onShowSources: (spans: GroundingSpan[], openText: boolean) => void
}

const AnswerCard = ({ caseId, exchange, onShowSources }: AnswerCardProps) => {
  const setDraft = useConversations((state) => state.setDraft)
  const draft = useMutation({
    mutationFn: () => api.draft(caseId, exchange.question, exchange.answer),
    onSuccess: ({ message }) => setDraft(caseId, exchange.id, message),
    onError: (error) =>
      toast.error('Could not draft a reply', { description: error.message }),
  })

  const handleCopy = async (text: string): Promise<void> => {
    await navigator.clipboard.writeText(text)
    toast.success('Copied to clipboard')
  }

  return (
    <article className="space-y-3">
      <p className="ml-auto w-fit max-w-[85%] rounded-3xl rounded-br-lg bg-primary px-4 py-2.5 font-medium text-primary-foreground">
        {exchange.question}
      </p>
      <div className="space-y-3 glass rounded-3xl rounded-tl-lg p-5">
        <p className="text-[0.95rem] leading-relaxed whitespace-pre-wrap">{exchange.answer}</p>

        {exchange.grounding.length > 0 ? (
          <div>
            <div className="mb-1.5 flex items-center justify-between gap-2">
              <p className="text-xs font-medium text-muted-foreground">
                Found on the bill
              </p>
              <Button variant="link" size="xs" onClick={() => onShowSources(exchange.grounding, true)}>
                View in text
              </Button>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {exchange.grounding.map((span) => (
                <Button
                  key={`${span.start}-${span.end}`}
                  variant="outline"
                  size="xs"
                  className="h-auto max-w-full py-0.5"
                  onClick={() => onShowSources([span], false)}
                  title={span.match === 'approximate' ? 'Approximate match' : 'Exact match'}
                >
                  <MapPin />
                  <span className="truncate" dir="auto">
                    {span.match === 'approximate' && '≈ '}
                    {span.text}
                  </span>
                </Button>
              ))}
            </div>
          </div>
        ) : (
          <p className="text-xs text-muted-foreground">
            No supporting passage could be located. Verify against the bill.
          </p>
        )}

        {exchange.draft === undefined ? (
          <div className="flex gap-2">
            <Button size="sm" onClick={() => draft.mutate()} disabled={draft.isPending}>
              {draft.isPending ? <Loader2 className="animate-spin" /> : <PenLine />}
              Draft reply
            </Button>
            <Button variant="ghost" size="sm" onClick={() => handleCopy(exchange.answer)}>
              <Copy /> Copy answer
            </Button>
          </div>
        ) : (
          <div className="space-y-2 rounded-lg bg-muted p-3">
            <label className="text-xs font-medium text-muted-foreground" htmlFor={exchange.id}>
              Reply to customer (editable)
            </label>
            <Textarea
              id={exchange.id}
              value={exchange.draft}
              onChange={(event) => setDraft(caseId, exchange.id, event.target.value)}
              className="min-h-32 bg-card"
            />
            <div className="flex gap-2">
              <Button size="sm" onClick={() => handleCopy(exchange.draft ?? '')}>
                <Copy /> Copy reply
              </Button>
              <Button variant="ghost" size="sm" onClick={() => draft.mutate()} disabled={draft.isPending}>
                {draft.isPending && <Loader2 className="animate-spin" />}
                Regenerate
              </Button>
            </div>
          </div>
        )}
      </div>
    </article>
  )
}

export const AskTab = ({
  caseId,
  onShowSources,
}: {
  caseId: string
  onShowSources: (spans: GroundingSpan[], openText: boolean) => void
}) => {
  const [question, setQuestion] = useState('')
  const exchanges = useConversations((state) => state.byCase[caseId])
  const add = useConversations((state) => state.add)
  const ask = useMutation({
    mutationFn: (text: string) => api.ask(caseId, text),
    onSuccess: ({ answer, grounding }, text) => {
      add(caseId, { id: crypto.randomUUID(), question: text, answer, grounding })
      setQuestion('')
      onShowSources(grounding, false)
    },
    onError: (error) =>
      toast.error('Could not answer', { description: error.message }),
  })

  const handleAsk = (text: string): void => {
    if (text.trim() && !ask.isPending) ask.mutate(text.trim())
  }
  const handleSubmit = (event: FormEvent): void => {
    event.preventDefault()
    handleAsk(question)
  }

  return (
    <div className="space-y-5">
      <div className="glass rounded-3xl p-3">
          <form onSubmit={handleSubmit} className="space-y-2">
            <Textarea
              value={question}
              onChange={(event) => setQuestion(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter' && !event.shiftKey) {
                  event.preventDefault()
                  handleAsk(question)
                }
              }}
              maxLength={1000}
              placeholder="Type the customer’s question…"
              aria-label="Customer question"
            />
            <div className="flex flex-wrap items-center gap-1.5">
              {SUGGESTIONS.map((text) => (
                <Button
                  key={text}
                  type="button"
                  variant="secondary"
                  size="xs"
                  onClick={() => setQuestion(text)}
                >
                  {text}
                </Button>
              ))}
              <Button type="submit" className="ml-auto" disabled={!question.trim() || ask.isPending}>
                {ask.isPending ? <Loader2 className="animate-spin" /> : <Send />}
                {ask.isPending ? 'Answering…' : 'Ask'}
              </Button>
            </div>
          </form>
      </div>

      {!exchanges?.length && (
        <p className="flex items-center justify-center gap-2 py-6 text-sm text-muted-foreground">
          <MessageSquareText className="size-4" />
          Answers use only what is printed on this bill.
        </p>
      )}
      {exchanges?.map((exchange) => (
        <AnswerCard key={exchange.id} caseId={caseId} exchange={exchange} onShowSources={onShowSources} />
      ))}
    </div>
  )
}
