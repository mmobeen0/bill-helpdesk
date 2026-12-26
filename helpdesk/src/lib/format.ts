const amount = new Intl.NumberFormat('en-PK', { maximumFractionDigits: 2 })
const EMPTY = '—'
const MONTHS = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
]

export const formatNumber = (value: number | null | undefined): string =>
  value === null || value === undefined ? EMPTY : amount.format(value)

export const formatMoney = (value: number | null | undefined): string =>
  value === null || value === undefined ? EMPTY : `PKR ${amount.format(value)}`

/** `2026-09` becomes `Sep 2026`. */
export const formatMonth = (value: string | null | undefined): string => {
  const match = value?.match(/^(\d{4})-(\d{2})$/)
  const name = match ? MONTHS[Number(match[2]) - 1] : undefined
  return match && name ? `${name} ${match[1]}` : (value ?? EMPTY)
}

/** `2026-09-28` becomes `28 Sep 2026`, without timezone shifts. */
export const formatDate = (value: string | null | undefined): string => {
  const match = value?.match(/^(\d{4})-(\d{2})-(\d{2})$/)
  const name = match ? MONTHS[Number(match[2]) - 1] : undefined
  return match && name ? `${Number(match[3])} ${name} ${match[1]}` : (value ?? EMPTY)
}

/** Whole days from today to an ISO date; negative when past. */
export const daysUntil = (value: string, today: Date = new Date()): number => {
  const [year, month, day] = value.split('-').map(Number)
  const from = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate())
  return Math.round((Date.UTC(year, month - 1, day) - from) / 86_400_000)
}

export const describeDue = (days: number): string => {
  if (days === 0) return 'Due today'
  const count = `${Math.abs(days)} day${Math.abs(days) === 1 ? '' : 's'}`
  return days < 0 ? `${count} overdue` : `Due in ${count}`
}

export const humanize = (value: string): string => {
  const acronyms: Record<string, string> = { fpa: 'FPA', gst: 'GST' }
  const words = value.replaceAll('_', ' ')
  return acronyms[value] ?? words.charAt(0).toUpperCase() + words.slice(1)
}
