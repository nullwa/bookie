'use client'

import { useEffect, useRef } from 'react'

//#region Constants

/**
 * How long a figure takes to settle, in milliseconds.
 */
const PACE = 1400

//#endregion

//#region Component

/**
 * A figure that counts to its value when it comes on screen, once.
 * For visitors who prefer less motion it stands still.
 *
 * @param props - The component's props
 * @param props.from - Where it starts to count
 * @param props.to - Its value
 * @returns The figure
 */
export function Ticker({ from, to }: { from: number; to: number }) {
  const ref = useRef<HTMLSpanElement>(null)

  useEffect(() => {
    const figure = ref.current
    if (!figure || matchMedia('(prefers-reduced-motion: reduce)').matches) return
    let frame = 0
    const watcher = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return
      watcher.disconnect()
      const start = performance.now()
      const count = (time: number) => {
        const share = Math.min(1, Math.max(0, (time - start) / PACE))
        figure.textContent = String(Math.round(from + (to - from) * (1 - (1 - share) ** 4)))
        if (share < 1) frame = requestAnimationFrame(count)
      }
      count(start)
    })
    watcher.observe(figure)
    return () => {
      cancelAnimationFrame(frame)
      watcher.disconnect()
      figure.textContent = String(to)
    }
  }, [from, to])

  return <span ref={ref}>{to}</span>
}

//#endregion
