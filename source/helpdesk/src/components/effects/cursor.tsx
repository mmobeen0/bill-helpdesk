import { useEffect, useRef } from 'react'
import { useFinePointer, useMotion } from '@/components/effects/use-motion'

const INTERACTIVE =
  'a, button:not(:disabled), [role="tab"], [role="option"], [role="menuitem"], [role="slider"], [data-slot="slider"], label, .cursor-pointer'
const TEXT = 'input, textarea, [contenteditable="true"]'

const modeFor = (target: Element): string => {
  if (target.closest(TEXT)) return 'text'
  if (target.closest(INTERACTIVE)) return 'action'
  return target.closest('.locatable[aria-description]') ? 'locate' : 'idle'
}

/** An arrow pointer that reacts to what is under it. */
export const Cursor = () => {
  const pointer = useRef<HTMLDivElement>(null)
  const fine = useFinePointer()
  const motion = useMotion()
  const active = fine && motion

  useEffect(() => {
    const arrow = pointer.current
    if (!active || !arrow) return

    const root = document.documentElement
    const setMode = (mode: string): void => {
      arrow.dataset.mode = mode
    }

    const handleMove = (event: PointerEvent): void => {
      if (event.pointerType === 'touch') return
      root.classList.add('custom-cursor')
      arrow.style.translate = `${event.clientX}px ${event.clientY}px`
      if (event.target instanceof Element) setMode(modeFor(event.target))
    }
    const handleLeave = (): void => setMode('away')
    const handlePress = (event: PointerEvent): void => {
      arrow.toggleAttribute('data-pressed', event.type === 'pointerdown')
    }

    window.addEventListener('pointermove', handleMove)
    window.addEventListener('pointerdown', handlePress)
    window.addEventListener('pointerup', handlePress)
    root.addEventListener('pointerleave', handleLeave)
    return () => {
      root.classList.remove('custom-cursor')
      window.removeEventListener('pointermove', handleMove)
      window.removeEventListener('pointerdown', handlePress)
      window.removeEventListener('pointerup', handlePress)
      root.removeEventListener('pointerleave', handleLeave)
    }
  }, [active])

  if (!active) return null
  return (
    <div ref={pointer} data-mode="away" aria-hidden="true" className="cursor-arrow">
      {/* The tip sits at 3,3 so that it lands exactly on the pointer. */}
      <svg viewBox="0 0 24 24" width="24" height="24">
        <path d="M3 3l6.8 17.6 2.6-7.5 7.5-2.6z" />
      </svg>
    </div>
  )
}
