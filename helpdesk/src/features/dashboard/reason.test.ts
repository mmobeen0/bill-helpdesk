import { describe, expect, it } from 'vitest'
import { reviewReason } from './reason'
import type { Case, CheckResult } from '@/lib/types'

const check: CheckResult = {
  name: 'Charges',
  status: 'mismatch',
  computed: 1415,
  printed: 1243,
  detail: '',
}

const base: Case = {
  id: 'a',
  filename: 'a.png',
  created_at: '',
  state: 'done',
  error: null,
  record: null,
  checks: [check],
  status: 'Needs review',
  progress: null,
}

describe('reviewReason', () => {
  it('names the failed check with both figures', () => {
    expect(reviewReason(base)).toBe(
      'Charge lines don’t add up: calculated 1,415, printed 1,243',
    )
  })

  it('prefers the processing error', () => {
    const error = { code: 'ocr_error', message: 'OCR failed' }
    expect(reviewReason({ ...base, error })).toBe('OCR failed')
  })
})
