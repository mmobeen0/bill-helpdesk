import type { HTMLAttributes } from 'react'
import type { Locations } from '@/lib/types'

/** Props that make an element point at its value on the bill. */
export type Locate = (key: string) => HTMLAttributes<HTMLElement>

export const locator =
  (locations: Locations | undefined, show: (key: string | null) => void): Locate =>
  (key) => {
    if (!locations?.[key]) return {}
    return {
      tabIndex: 0,
      onMouseEnter: () => show(key),
      onMouseLeave: () => show(null),
      onFocus: () => show(key),
      onBlur: () => show(null),
      // Read by the `locatable` styles.
      'aria-description': 'Highlighted on the bill',
    }
  }
