'use client'

import { type ComponentProps, type FC, useEffect, useRef, useState } from 'react'
import { useSize } from '../utils/theme'
import { tm, cva, type VariantProps } from '../utils/tw-merge'

/**
 * // core/ui/loader.tsx
 * Figma source: → Loader;
 *
 * A 3×3 grid of cells lighting up in a pattern, for work of unknown length.
 * On its own it is a small spinner; add a `label` and it says what is happening,
 * with a light sweeping across the words and a timer counting up beside them.
 *
 * The animations run from the Web Animations API, so the file needs no CSS keyframes.
 * Reduced motion holds the grid still and the label plain; the timer still counts.
 */
const Loader: FC<Props> = ({ label, timer, since, variant = 'drive', state, size, className, 'aria-label': ariaLabel, ...rest }) => {
  size = useSize(size)
  const showTimer = timer ?? !!label
  const { delays, dur, round } = PATTERNS[variant]

  const grid = useRef<HTMLSpanElement>(null)
  const text = useRef<HTMLSpanElement>(null)

  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    // every cell starts on the same frame, so the pattern stays in step
    const cells = [...(grid.current?.children ?? [])] as HTMLElement[]
    const anims = cells.flatMap((cell, i) => {
      const delay = delays[i]
      if (delay === null) return []
      return [cell.animate(PIXEL, { duration: dur, delay, iterations: Infinity, easing: 'ease-in-out' })]
    })
    if (text.current) anims.push(text.current.animate(SWEEP, { duration: 1400, iterations: Infinity }))
    return () => anims.forEach((a) => a.cancel())
  }, [delays, dur, label])

  return (
    <div data-slot='loader' role='status' className={tm(root({ size }), className)} {...rest}>
      <span ref={grid} aria-hidden='true' className={grid_({ state, size })}>
        {delays.map((delay, i) => (
          <span key={i} className={tm('bg-current', round ? 'rounded-full' : 'rounded-[1px]', delay === null ? 'opacity-[0.07]' : 'opacity-15')} />
        ))}
      </span>

      {
        label ?
          <span ref={text} className='bg-clip-text text-transparent first-letter:uppercase' style={{ backgroundImage: SHIMMER, backgroundSize: '200% 100%', backgroundPosition: '100% 0' }}>
            {label}
          </span>
          // no visible text: screen readers still hear what is going on
        : <span className='sr-only'>{ariaLabel ?? 'Loading'}</span>
      }

      {showTimer && <Elapsed since={since} />}
    </div>
  )
}
Loader.displayName = 'Loader'
export { Loader }

// types
/**
 * drive: square cells, a chevron-shaped wave driving right; the 650ms cycle is
 *        shorter than the sweep, so two fronts are always in flight
 * dots:  the same wave, with round cells
 * orbit: a light lapping the edge of the grid
 */
type Variant = 'drive' | 'dots' | 'orbit'

type Props = Omit<ComponentProps<'div'>, 'children'> &
  VariantProps<typeof grid_> & {
    /** what is happening; leave it out for the grid on its own */
    label?: string
    /** the time since the loader appeared; on by default when there is a label */
    timer?: boolean
    /** when the work started (a Date or ms timestamp), so the timer survives a remount */
    since?: Date | number
    variant?: Variant
  }

// functions
/** a counter in its own component, so the grid doesn't re-render ten times a second */
const Elapsed = ({ since }: { since?: Date | number }) => {
  const [ds, setDs] = useState<number | null>(null)

  useEffect(() => {
    const start = since === undefined ? Date.now() : +since
    // read from the clock, not counted, so it never drifts or lags when the tab is busy
    const tick = () => setDs(Math.max(0, Math.floor((Date.now() - start) / 100)))
    tick()
    const id = setInterval(tick, 100)
    return () => clearInterval(id)
  }, [since])

  const total = (ds ?? 0) / 10
  const text = total < 60 ? `${total.toFixed(1)}s` : `${Math.floor(total / 60)}m ${(total % 60).toFixed(1)}s`
  // aria-hidden: a live region that changes every 100ms would be read without end
  return (
    <span aria-hidden='true' className='font-mono text-foreground-muted tabular-nums'>
      {text}
    </span>
  )
}

// consts
const PIXEL: Keyframe[] = [{ opacity: 0.15 }, { opacity: 1, offset: 0.12 }, { opacity: 0.15 }]
const SWEEP: Keyframe[] = [{ backgroundPosition: '100% 0' }, { backgroundPosition: '-100% 0' }]
const SHIMMER = 'linear-gradient(90deg, var(--color-foreground-muted) 35%, var(--color-foreground-primary) 50%, var(--color-foreground-muted) 65%)'

/** each cell's delay in ms, row by row; null keeps a cell dim */
const chevron = Array.from({ length: 9 }, (_, i) => ((i % 3) + Math.abs(Math.floor(i / 3) - 1)) * 90)
const diagonal = Array.from({ length: 9 }, (_, i) => (Math.floor(i / 3) + (i % 3)) * 90)
const ring = Array.from({ length: 9 }, (_, i) => {
  const k = [0, 1, 2, 5, 8, 7, 6, 3].indexOf(i)
  return k === -1 ? null : k * 110
})

const PATTERNS: Record<Variant, { delays: (number | null)[]; dur: number; round: boolean }> = {
  drive: { delays: chevron, dur: 650, round: false },
  dots: { delays: diagonal, dur: 650, round: true },
  orbit: { delays: ring, dur: 950, round: false },
}

// styles
const root = cva('flex w-fit items-center', {
  variants: {
    size: {
      sm: 'gap-2 text-sm',
      md: 'gap-2.5 text-sm',
      lg: 'gap-3 text-base',
    },
  },
  defaultVariants: { size: 'md' },
})

/** the grid takes its colour from `text-*`, so `current` follows the text around it, as in a button */
const grid_ = cva('grid shrink-0 grid-cols-3 grid-rows-3', {
  variants: {
    state: {
      default: 'text-foreground-muted',
      current: 'text-current',
      brand: 'text-brand',
      info: 'text-info',
      success: 'text-success',
      warning: 'text-warning',
      error: 'text-error',
    },
    // cell size and gap: an 11, 15 or 22px square
    size: {
      sm: 'size-2.75 gap-px',
      md: 'size-3.75 gap-[1.5px]',
      lg: 'size-5.5 gap-0.5',
    },
  },
  defaultVariants: { state: 'default', size: 'md' },
})
