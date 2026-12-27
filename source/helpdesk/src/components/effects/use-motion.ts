import { useSyncExternalStore } from 'react'
import { useThemeStore } from '@/store/theme'

const useMediaQuery = (query: string): boolean =>
  useSyncExternalStore(
    (onChange) => {
      const list = window.matchMedia(query)
      list.addEventListener('change', onChange)
      return () => list.removeEventListener('change', onChange)
    },
    () => window.matchMedia(query).matches,
  )

/** Effects are on unless switched off here or by the operating system. */
export const useMotion = (): boolean => {
  const enabled = useThemeStore((state) => state.effects)
  const reduced = useMediaQuery('(prefers-reduced-motion: reduce)')
  return enabled && !reduced
}

/** A mouse or trackpad, as opposed to touch. */
export const useFinePointer = (): boolean => useMediaQuery('(pointer: fine)')
