import Lenis from 'lenis'
import 'lenis/dist/lenis.css'
import { useEffect, useRef } from 'react'
import { useLocation } from 'react-router'
import { useMotion } from '@/components/effects/use-motion'

/** Eases wheel scrolling of the page and of the panels inside it. */
export const useSmoothScroll = (): void => {
  const motion = useMotion()
  const { pathname } = useLocation()
  const scroller = useRef<Lenis | null>(null)

  useEffect(() => {
    if (!motion) return
    const lenis = new Lenis({
      autoRaf: true,
      allowNestedScroll: true,
      lerp: 0.11,
      // Leave the page alone while a dialog or menu has locked it.
      virtualScroll: () => !document.body.hasAttribute('data-scroll-locked'),
    })
    scroller.current = lenis
    return () => {
      scroller.current = null
      lenis.destroy()
    }
  }, [motion])

  // Stop any momentum from the previous page.
  useEffect(() => {
    scroller.current?.scrollTo(window.scrollY, { immediate: true, force: true })
  }, [pathname])
}
