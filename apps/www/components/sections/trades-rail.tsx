import type { FC, ReactNode } from 'react'
import { useEffect, useRef } from 'react'
import Image from 'next/image'

import { ChevronLeft, ChevronRight } from 'lucide-react'

import { Button } from '@bookie/ui/button'

import { TradeLink } from '@/components/shared/trade-link'

import type { Dictionary } from '@/i18n'

import { useI18N } from '@/providers/i18n-provider'

//#region Rail

/**
 * The photos of the rail, by the name of their file after `photo-`, and the trade each opens in "Your page".
 */
const PHOTOS: Record<keyof Dictionary['trades']['items'], TradeType> = { hair: 'salon', restaurant: 'restaurant', barber: 'salon', clinic: 'clinic', spa: 'salon', padel: 'court', nails: 'salon' }

/**
 * How far an arrow moves the rail: two cards and their gaps, in pixels.
 */
const STEP = 596

/**
 * The props of {@link TradesRail}.
 */
interface ComponentProps {
  /**
   * The title of the section, across from the arrows.
   */
  heading: ReactNode
}

/**
 * A row of photos that runs past the edge of the window.
 * With a mouse it moves along with the page, until the visitor moves it. It never moves alone on a touch screen, or when the visitor asked for less motion.
 *
 * @param props - The rail's props
 * @returns The title, the arrows and the row
 */
export const TradesRail: FC<ComponentProps> = ({ heading }) => {
  const { trades: text } = useI18N().t
  const rail = useRef<HTMLElement>(null)
  const released = useRef(false)

  useEffect(() => {
    const still = window.matchMedia('(prefers-reduced-motion: reduce), (pointer: coarse)')
    const follow = () => {
      const element = rail.current
      if (!element || released.current || still.matches) return
      const { top, height } = element.getBoundingClientRect()
      const room = window.innerHeight - height + 60
      const progress = Math.min(1, Math.max(0, (room - top) / Math.max(320, room + height * 0.35)))
      element.scrollLeft = direction(element) * progress * (element.scrollWidth - element.clientWidth)
    }
    follow()
    window.addEventListener('scroll', follow, { passive: true })
    return () => window.removeEventListener('scroll', follow)
  }, [])

  useEffect(() => {
    const element = rail.current
    const release = (event: Event) => {
      // A wheel that only turns up and down moves the page, not the rail.
      if (!(event instanceof WheelEvent) || event.deltaX) released.current = true
    }
    const events = ['pointerdown', 'keydown', 'wheel']
    events.forEach((name) => element?.addEventListener(name, release, { passive: true }))
    return () => events.forEach((name) => element?.removeEventListener(name, release))
  }, [])

  const move = (steps: number) => {
    const element = rail.current
    if (!element) return
    released.current = true
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    element.scrollBy({ left: direction(element) * steps * STEP, behavior: calm ? 'auto' : 'smooth' })
  }

  return (
    <>
      <div className='column flex items-end justify-between gap-8'>
        <div>{heading}</div>
        <div className='mb-7 hidden gap-2 desk:flex'>
          <Button state='neutral' variant='outline' radius='rounded' aria-label={text.previous} prefix={<ChevronLeft size={18} strokeWidth={1.8} className='rtl:-scale-x-100' />} onClick={() => move(-1)} className={ARROW} />
          <Button state='neutral' variant='outline' radius='rounded' aria-label={text.next} prefix={<ChevronRight size={18} strokeWidth={1.8} className='rtl:-scale-x-100' />} onClick={() => move(1)} className={ARROW} />
        </div>
      </div>
      <section
        ref={rail}
        aria-label={text.badge}
        // A region that scrolls has to be reached with the keyboard.
        // oxlint-disable-next-line jsx-a11y/no-noninteractive-tabindex
        tabIndex={0}
        className='bleed flex gap-3 overflow-x-auto py-1 -outline-offset-3 scrollbar-none pointer-coarse:snap-x pointer-coarse:snap-proximity pointer-coarse:scroll-px-6'>
        {(Object.keys(PHOTOS) as (keyof typeof PHOTOS)[]).map((photo) => (
          <TradeLink
            key={photo}
            trade={PHOTOS[photo]}
            draggable={false}
            className='relative flex h-125 w-[min(286px,76vw)] flex-none snap-start items-end overflow-hidden rounded-xl bg-eclipse text-white transition-[scale] duration-160 ease-soft motion-safe:active:scale-[0.985]'>
            <Image src={`/images/photo-${photo}.jpg`} alt={text.items[photo].alt} fill sizes='334px' draggable={false} className='object-cover' />
            <span aria-hidden='true' className='shade absolute inset-x-0 top-2/5 bottom-0' />
            <span className='relative p-6 text-lg leading-[1.45] text-pretty text-snow/82'>
              <strong className='font-semibold text-snow'>{text.items[photo].title}</strong> {text.items[photo].text}
            </span>
          </TradeLink>
        ))}
      </section>
    </>
  )
}

//#endregion

//#region Helpers

/**
 * The classes of the two arrows.
 */
const ARROW = 'size-[46px]! border-edge motion-safe:active:scale-97'

/**
 * Finds which way an element scrolls. In a right-to-left page `scrollLeft` goes from 0 to negative numbers.
 *
 * @param element - The element
 * @returns `1` from left to right, `-1` from right to left
 */
function direction(element: Element) {
  return getComputedStyle(element).direction === 'rtl' ? -1 : 1
}

//#endregion
