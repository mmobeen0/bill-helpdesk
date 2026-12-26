import { formatNumber } from '@/lib/format'
import type { Case } from '@/lib/types'

const PROBLEM: Record<string, string> = {
  Units: 'Units don’t match the meter readings',
  Charges: 'Charge lines don’t add up',
  Taxes: 'Tax lines don’t add up',
  'Current bill': 'Current bill doesn’t add up',
}

/** One line telling staff why a case is in the queue. */
export const reviewReason = (item: Case): string => {
  if (item.error) return item.error.message
  const mismatches = item.checks.filter((check) => check.status === 'mismatch')
  const [first] = mismatches
  if (first) {
    const problem = PROBLEM[first.name] ?? `${first.name} doesn’t match`
    const figures = `calculated ${formatNumber(first.computed)}, printed ${formatNumber(first.printed)}`
    const more = mismatches.length > 1 ? `, and ${mismatches.length - 1} more` : ''
    return `${problem}: ${figures}${more}`
  }
  const bill = item.record?.level1
  if (bill && bill.due_date === null) return 'No due date could be read'
  if (bill && bill.payable_within_due_date === null) {
    return 'No payable amount could be read'
  }
  return 'Check this bill before replying'
}
