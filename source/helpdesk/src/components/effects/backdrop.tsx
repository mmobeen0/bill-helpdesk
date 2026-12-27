import { useEffect, useRef } from 'react'
import { useMotion } from '@/components/effects/use-motion'
import { useThemeStore } from '@/store/theme'

const GAP = 26
const REACH = 190

/** A dot grid that parts and lights up around the pointer. */
const DotField = () => {
  const canvas = useRef<HTMLCanvasElement>(null)
  const motion = useMotion()
  const theme = useThemeStore((state) => state.theme)

  useEffect(() => {
    const element = canvas.current
    const context = element?.getContext('2d')
    if (!element || !context) return

    const styles = getComputedStyle(document.documentElement)
    const idle = styles.getPropertyValue('--dot').trim()
    const lit = styles.getPropertyValue('--primary').trim()
    const target = { x: -REACH, y: -REACH }
    const eased = { ...target }
    let frame = 0

    const draw = (): void => {
      context.clearRect(0, 0, window.innerWidth, window.innerHeight)
      for (let x = GAP / 2; x < window.innerWidth; x += GAP) {
        for (let y = GAP / 2; y < window.innerHeight; y += GAP) {
          const distance = Math.hypot(x - eased.x, y - eased.y)
          const pull = Math.max(0, 1 - distance / REACH) ** 2
          const push = (pull * 14) / (distance || 1)
          context.globalAlpha = pull > 0.02 ? 0.3 + pull * 0.7 : 1
          context.fillStyle = pull > 0.02 ? lit : idle
          context.beginPath()
          context.arc(
            x + (x - eased.x) * push,
            y + (y - eased.y) * push,
            1.1 + pull * 2.2,
            0,
            Math.PI * 2,
          )
          context.fill()
        }
      }
    }

    // Runs only while the field is catching up with the pointer.
    const step = (): void => {
      eased.x += (target.x - eased.x) * 0.14
      eased.y += (target.y - eased.y) * 0.14
      draw()
      const settled = Math.hypot(target.x - eased.x, target.y - eased.y) < 0.5
      frame = settled ? 0 : requestAnimationFrame(step)
    }

    const handleMove = (event: PointerEvent): void => {
      target.x = event.clientX
      target.y = event.clientY
      frame ||= requestAnimationFrame(step)
    }
    const handleResize = (): void => {
      const scale = window.devicePixelRatio
      element.width = window.innerWidth * scale
      element.height = window.innerHeight * scale
      context.setTransform(scale, 0, 0, scale, 0, 0)
      draw()
    }

    handleResize()
    window.addEventListener('resize', handleResize)
    if (motion) window.addEventListener('pointermove', handleMove)
    return () => {
      cancelAnimationFrame(frame)
      window.removeEventListener('resize', handleResize)
      window.removeEventListener('pointermove', handleMove)
    }
  }, [motion, theme])

  return <canvas ref={canvas} className="absolute inset-0 size-full" />
}

export const Backdrop = () => {
  const motion = useMotion()
  return (
    <div
      aria-hidden="true"
      data-still={motion ? undefined : ''}
      className="pointer-events-none fixed inset-0 -z-10 overflow-hidden"
    >
      <div className="orb orb-1" />
      <div className="orb orb-2" />
      <div className="orb orb-3" />
      <div className="orb orb-4" />
      <DotField />
    </div>
  )
}
