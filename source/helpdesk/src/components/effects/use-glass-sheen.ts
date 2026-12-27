import { useEffect } from 'react'
import { useFinePointer, useMotion } from '@/components/effects/use-motion'

/** Tells the glass panel under the pointer where to draw its highlight. */
export const useGlassSheen = (): void => {
  const fine = useFinePointer()
  const motion = useMotion()

  useEffect(() => {
    if (!fine || !motion) return
    let lit: HTMLElement | null = null

    const clear = (): void => {
      lit?.style.removeProperty('--sheen-x')
      lit?.style.removeProperty('--sheen-y')
      lit = null
    }
    const handleMove = (event: PointerEvent): void => {
      const panel =
        event.target instanceof Element
          ? event.target.closest<HTMLElement>('.glass')
          : null
      if (panel !== lit) clear()
      if (!panel) return
      const box = panel.getBoundingClientRect()
      panel.style.setProperty('--sheen-x', `${event.clientX - box.left}px`)
      panel.style.setProperty('--sheen-y', `${event.clientY - box.top}px`)
      lit = panel
    }

    window.addEventListener('pointermove', handleMove)
    return () => {
      window.removeEventListener('pointermove', handleMove)
      clear()
    }
  }, [fine, motion])
}
