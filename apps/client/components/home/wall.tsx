'use client'

import { useEffect, useRef } from 'react'

//#region Types

/**
 * An hour on the wall: its place and its height in pixels, and how it looks.
 */
type Cell = {
  /**
   * How far it is from the left.
   */
  x: number
  /**
   * How far it is from the top.
   */
  y: number
  /**
   * How tall it is.
   */
  tall: number
  /**
   * Its own number from 0 to 1, so that no two fill at the same moment.
   */
  seed: number
  /**
   * How visible it is, from 0 to 1. The wall leaves the words alone.
   */
  fade: number
  /**
   * Its colour, in red, green and blue.
   */
  colour: string
  /**
   * How warm the pointer has made it, from 0 to 1.
   */
  heat: number
}

/**
 * Where a wall shows: `hero` leaves room for the first screen, `corners` for something in the middle,
 * `right` for words on the left, and `full` shows all of it.
 */
type Shape = 'hero' | 'corners' | 'right' | 'full'

//#endregion

//#region Constants

/**
 * The size of the hours in pixels: how wide a column is, how tall one step is, and the space between two.
 */
const SIZE = { wide: 72, step: 36, gap: 6 }

/**
 * The same for a wall inside a card, where everything is smaller.
 */
const SMALL = { wide: 48, step: 24, gap: 4 }

/**
 * The colours of a wall, from its left to its right, in red, green and blue.
 */
const INKS = {
  blue: [[86, 92, 240], [2, 114, 213], [20, 178, 232]],
  white: [[255, 255, 255], [255, 255, 255], [255, 255, 255]],
}

/**
 * How long a ripple takes to cross the wall, in milliseconds.
 */
const RIPPLE = 2200

//#endregion

//#region Component

/**
 * A wall of calendar hours that fill and empty slowly while it is on screen. It fills its parent, which must be
 * positioned. The hours warm up under the pointer, and a ripple crosses them each time `signal` changes.
 *
 * For visitors who prefer less motion it is drawn once.
 *
 * @param props - The component's props
 * @param props.shape - Where it shows
 * @param props.ink - Its colours
 * @param props.signal - A number that sends a ripple when it changes
 * @param props.start - The number of its first column. Walls side by side need their own, or they look the same
 * @returns The drawing, as decoration
 */
export function Wall({ shape, ink = 'blue', signal = 0, start = 0 }: { shape: Shape; ink?: keyof typeof INKS; signal?: number; start?: number }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const sentAt = useRef(-Infinity)

  useEffect(() => {
    if (signal) sentAt.current = performance.now()
  }, [signal])

  useEffect(() => {
    const canvas = ref.current
    const context = canvas?.getContext('2d')
    if (!canvas || !context) return
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches
    const size = shape === 'hero' ? SIZE : SMALL
    // A ripple starts from the calendar on the first screen, and from the middle elsewhere.
    const [left, top] = shape === 'hero' ? [0.62, 0.6] : [0.5, 0.5]
    // White stands out more on a colour than a colour does on white.
    const strength = ink === 'white' ? 0.6 : 1
    let frame = 0
    let cells: Cell[] = []
    let pointer: { x: number; y: number } | null = null

    const paint = (time: number) => {
      const { clientWidth: width, clientHeight: height } = canvas
      const ripple = (time - sentAt.current) / RIPPLE
      context.clearRect(0, 0, width, height)
      for (const cell of cells) {
        const [x, y] = [cell.x + size.wide / 2, cell.y + cell.tall / 2]
        const near = pointer ? Math.exp(-((x - pointer.x) ** 2 + (y - pointer.y) ** 2) / 9000) : 0
        // It warms up at once and cools down slowly, so the pointer leaves a trail.
        cell.heat += (near - cell.heat) * (near > cell.heat ? 0.2 : 0.03)
        const full = Math.max(0, Math.sin(time / 2600 + cell.seed * Math.PI * 2)) ** 5
        const away = Math.hypot(x - width * left, y - height * top) - ripple * width * 0.8
        const lit = ripple > 0 && ripple < 1 ? Math.exp(-(away * away) / 9000) * (1 - ripple) : 0
        context.fillStyle = `rgb(${cell.colour} / ${strength * cell.fade * Math.min(0.7, 0.07 + 0.2 * full + 0.3 * cell.heat + 0.4 * lit)})`
        context.beginPath()
        context.roundRect(cell.x, cell.y, size.wide - size.gap, cell.tall - size.gap, size.gap)
        context.fill()
      }
    }
    const play = (time: number) => {
      paint(time)
      frame = requestAnimationFrame(play)
    }
    const sizer = new ResizeObserver(() => {
      const ratio = Math.min(devicePixelRatio, 2)
      canvas.width = canvas.clientWidth * ratio
      canvas.height = canvas.clientHeight * ratio
      context.setTransform(ratio, 0, 0, ratio, 0, 0)
      cells = build(shape, INKS[ink], size, start, canvas.clientWidth, canvas.clientHeight)
      paint(calm ? 0 : performance.now())
    })
    const follow = (event: PointerEvent) => {
      const box = canvas.getBoundingClientRect()
      pointer = event.pointerType === 'mouse' && event.clientY < box.bottom ? { x: event.clientX - box.left, y: event.clientY - box.top } : null
    }
    const watcher = new IntersectionObserver(([entry]) => {
      cancelAnimationFrame(frame)
      removeEventListener('pointermove', follow)
      if (!entry.isIntersecting || calm) return
      frame = requestAnimationFrame(play)
      addEventListener('pointermove', follow, { passive: true })
    })
    sizer.observe(canvas)
    watcher.observe(canvas)
    return () => {
      cancelAnimationFrame(frame)
      removeEventListener('pointermove', follow)
      sizer.disconnect()
      watcher.disconnect()
    }
  }, [shape, ink, start])

  return <canvas ref={ref} aria-hidden="true" className="pointer-events-none absolute inset-0 size-full" />
}

//#endregion

//#region Helpers

/**
 * Lays the hours out in columns, like the bookings of a calendar: some last one step, some two or three.
 *
 * @param shape - Where the wall shows
 * @param inks - Its colours, from its left to its right
 * @param size - The size of its hours
 * @param start - The number of its first column
 * @param width - The width of the wall, in pixels
 * @param height - Its height, in pixels
 * @returns The hours that can be seen
 */
function build(shape: Shape, inks: number[][], size: typeof SIZE, start: number, width: number, height: number): Cell[] {
  const cells: Cell[] = []
  // The columns end at the right edge, where the wall is the strongest.
  for (let x = width - size.wide, column = start; x > -size.wide; x -= size.wide, column++) {
    const share = Math.min(1, Math.max(0, x / width)) * 2
    const [from, to] = share < 1 ? [inks[0], inks[1]] : [inks[1], inks[2]]
    const colour = from.map((value, index) => Math.round(value + (to[index] - value) * (share < 1 ? share : share - 1))).join(' ')
    for (let y = 0, row = 0; y < height; row++) {
      const seed = scatter(column, row)
      const tall = size.step * (1 + Math.floor(scatter(row, column + 50) * 3))
      const fade = visible(shape, x / width, y / height, width)
      if (fade > 0.01) cells.push({ x, y, tall, seed, fade, colour, heat: 0 })
      y += tall
    }
  }
  return cells
}

/**
 * Says how visible a wall is at a place.
 * On the first screen it shows above the calendar and beside the customer's card, never under the words or the end
 * of the calendar. Where the screen is narrow, only its top right corner is left.
 *
 * @param shape - Where the wall shows
 * @param x - How far the place is from the left, from 0 to 1
 * @param y - How far it is from the top, from 0 to 1
 * @param width - The width of the wall, in pixels
 * @returns How visible it is, from 0 to 1
 */
function visible(shape: Shape, x: number, y: number, width: number): number {
  if (shape === 'full') return 1
  if (shape === 'right') return smooth((x - 0.3) / 0.6)
  if (shape === 'corners') return smooth((Math.abs((x + 1 - y) / 2 - 0.5) - 0.06) / 0.34)
  if (width < 1024) return smooth(1.1 - Math.hypot((1 - x) / 0.65, y / 0.17))
  const top = smooth((x - 0.45) / 0.45) * (1 - smooth((y - 0.5) / 0.25))
  const low = 0.7 * smooth((y - 0.6) / 0.25) * (1 - smooth((x - 0.32) / 0.12))
  return Math.max(top, low)
}

/**
 * Gives a number that looks random and is the same each time.
 *
 * @param a - A number
 * @param b - Another number
 * @returns A number from 0 to 1
 */
function scatter(a: number, b: number): number {
  const value = Math.sin(a * 127.1 + b * 311.7) * 43758.5453
  return value - Math.floor(value)
}

/**
 * Eases a share at both of its ends.
 *
 * @param share - The share, which can be out of bounds
 * @returns The eased share, from 0 to 1
 */
function smooth(share: number): number {
  const t = Math.min(1, Math.max(0, share))
  return t * t * (3 - 2 * t)
}

//#endregion
