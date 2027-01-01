'use client'

import type { FC, PointerEvent, ReactNode } from 'react'
import { useEffect, useRef } from 'react'

import type { LucideIcon } from 'lucide-react'

import { Badge } from '@bookie/ui/badge'

//#region Section

/**
 * The props of {@link Section}.
 */
type SectionProps = {
  /**
   * Its name in the address, for the links that lead to it.
   */
  id?: string
  /**
   * The icon of the badge.
   */
  icon: LucideIcon
  /**
   * The text of the badge.
   */
  badge: string
  /**
   * The title, in two lines. The second one is grey.
   */
  title: string[]
  /**
   * Buttons across from the title.
   */
  actions?: ReactNode
  /**
   * How the content is placed:
   * - `column`: under the title, in the column of the page
   * - `split`: beside the title on a desktop, in two halves
   * - `bleed`: under the title, free to run to the edges of the window
   */
  layout?: 'column' | 'split' | 'bleed'
  /**
   * More classes, such as its background.
   */
  className?: string
  /**
   * Its content.
   */
  children: ReactNode
}

/**
 * A section of the page: a small badge, a title in two lines, then its content. The title and the content arrive when they're scrolled to.
 *
 * @param props - The section's props
 * @returns The section
 *
 * @example
 * <Section id='pricing' icon={Tag} badge={text.badge} title={text.title}>
 *   <Plans />
 * </Section>
 */
export const Section: FC<SectionProps> = ({ id, icon: Icon, badge, title, actions, layout = 'column', className = '', children }) => {
  const heading = useArrival<HTMLDivElement>()
  const content = useArrival<HTMLDivElement>()
  const body = (
    <div ref={content} className='min-w-0'>
      {children}
    </div>
  )

  return (
    <section id={id} className={`py-11 desk:py-16 ${className}`}>
      <div className={`column ${layout === 'split' ? 'grid gap-x-16 desk:grid-cols-2' : ''}`}>
        <div ref={heading} className='flex items-end justify-between gap-8 self-start'>
          <div>
            <div className='line'>
              <Badge state='brand' variant='filled' size='lg' radius='sm' label={badge} prefix={<Icon size={16} />} className='flex' />
            </div>
            <h2 className='mt-3 mb-6 max-w-250 text-3xl leading-[1.2] tracking-tight text-balance desk:text-4xl desk:leading-[1.2] rtl:tracking-normal'>
              <span className='line block [--line:1]'>{title[0]}</span> <span className='line block text-foreground-muted [--line:2]'>{title[1]}</span>
            </h2>
          </div>
          <div className='line [--line:3]'>{actions}</div>
        </div>
        {layout !== 'bleed' && body}
      </div>
      {layout === 'bleed' && body}
    </section>
  )
}

//#endregion

//#region Grid

/**
 * The props of {@link Grid}.
 */
type GridProps = {
  /**
   * Its {@link Tile}s.
   */
  children: ReactNode
}

/**
 * A grid of 12 columns, with a gap between its tiles. The frames near the pointer light up as it moves over them.
 *
 * @param props - The grid's props
 * @returns The grid
 */
export const Grid: FC<GridProps> = ({ children }) => {
  return (
    <div onPointerMove={light} className='lit grid grid-cols-12 gap-3'>
      {children}
    </div>
  )
}

/**
 * The props of {@link Tile}.
 */
type TileProps = {
  /**
   * How many of the 12 columns it takes on a desktop.
   */
  span: keyof typeof SPANS
  /**
   * A short title, at the bottom. Left out, the tile only has its content.
   */
  title?: string
  /**
   * The text that follows the title, on the same line.
   */
  text?: string
  /**
   * More classes.
   */
  className?: string
  /**
   * Its content, such as a picture.
   */
  children: ReactNode
}

/**
 * A framed tile of a {@link Grid}: its content, then its words. On phones it takes the whole width, or half of it for the smallest.
 * The tiles of a row arrive one after the other.
 *
 * @param props - The tile's props
 * @returns The tile
 */
export const Tile: FC<TileProps> = ({ span, title, text, className = 'bg-white dark:bg-eclipse', children }) => {
  const tile = useArrival<HTMLDivElement>()

  return (
    <div ref={tile} className={`relative flex min-w-0 flex-col overflow-hidden rounded-xl border border-separator ${SPANS[span]} ${className}`}>
      {children}
      {title && (
        <div className='px-6 pt-5 pb-6 text-lg leading-[1.45] text-pretty text-foreground-muted'>
          <h3 className='inline text-lg leading-[1.45] tracking-normal text-foreground-primary'>{title}</h3> <p className='inline'>{text}</p>
        </div>
      )}
    </div>
  )
}

//#endregion

//#region Arrival

/**
 * Makes an element arrive once, when it's scrolled to, like the first screen does with the page.
 * It's only hidden if it starts below the window, so the page is complete without JavaScript and nothing in view blinks.
 * Elements side by side arrive in the order they're read: the further from the start of the line, the later. One that holds others lets them arrive instead.
 *
 * @returns The ref of the element
 */
export function useArrival<Arriving extends HTMLElement>() {
  const ref = useRef<Arriving>(null)

  useEffect(() => {
    const element = ref.current
    if (!element) return
    const { top, left, right } = element.getBoundingClientRect()
    if (top < window.innerHeight) return
    const start = getComputedStyle(element).direction === 'rtl' ? window.innerWidth - right : left
    element.style.setProperty('--delay', `${Math.round((start / window.innerWidth) * SPREAD)}ms`)
    element.dataset.arrival = 'waiting'
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return
        element.dataset.arrival = 'shown'
        observer.disconnect()
      },
      { rootMargin: '0px 0px -12%' }
    )
    observer.observe(element)
    return () => observer.disconnect()
  }, [])

  return ref
}

//#endregion

//#region Helpers

/**
 * How much later an element on the far side of the window arrives than one at its start, in milliseconds.
 */
const SPREAD = 360

/**
 * Tells the frames of a {@link Grid} where the pointer is in the window. The `lit` class draws the light.
 *
 * @param event - The move of the pointer over the grid
 */
function light({ currentTarget, clientX, clientY }: PointerEvent<HTMLElement>) {
  currentTarget.style.setProperty('--x', `${clientX}px`)
  currentTarget.style.setProperty('--y', `${clientY}px`)
}

/**
 * The classes for each width of a {@link Tile}.
 */
const SPANS = {
  3: 'col-span-6 desk:col-span-3',
  4: 'col-span-12 desk:col-span-4',
  6: 'col-span-12 desk:col-span-6',
  8: 'col-span-12 desk:col-span-8',
}

//#endregion
