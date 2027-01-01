'use client'

import type { FC } from 'react'
import { useEffect, useRef } from 'react'
import Image from 'next/image'

import { BriefcaseBusiness, ChevronLeft, ChevronRight } from 'lucide-react'

import { Button } from '@bookie/ui/button'

import { Section } from '@/components/shared/section'

import type { Dictionary } from '@/i18n'

import { useI18N } from '@/providers/i18n-provider'
import { useLook } from '@/providers/look-provider'

//#region Section

/**
 * The trades Bookie is made for, in a row of photos. Each opens "Your page" for that trade.
 *
 * @returns The section
 */
export const Trades: FC = () => {
  const { trades: text } = useI18N().t
  const { setLook } = useLook()
  const rail = useRef<HTMLElement>(null)
  const released = useRef(false)

  useEffect(() => {
    const still = window.matchMedia('(prefers-reduced-motion: reduce), (pointer: coarse)')
    let frame = 0
    let last = 0
    let place = 0
    // The rail closes a part of the distance at each frame, so the steps of a mouse wheel become one glide.
    const glide = (now: number) => {
      const element = rail.current
      if (!element || released.current) return
      const target = destination(element)
      place += (target - place) * (1 - Math.exp((last - now) / GLIDE))
      last = now
      if (Math.abs(target - place) < 0.5) place = target
      element.scrollLeft = direction(element) * place
      frame = place === target ? 0 : requestAnimationFrame(glide)
    }
    const follow = () => {
      if (frame || released.current || still.matches) return
      last = performance.now()
      frame = requestAnimationFrame(glide)
    }
    follow()
    window.addEventListener('scroll', follow, { passive: true })
    return () => {
      window.removeEventListener('scroll', follow)
      cancelAnimationFrame(frame)
    }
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
    <Section
      id='trades'
      icon={BriefcaseBusiness}
      badge={text.badge}
      title={text.title}
      layout='bleed'
      className='overflow-hidden'
      actions={
        <div className='mb-7 hidden gap-2 desk:flex'>
          <Button size='lg' state='neutral' variant='outline' radius='rounded' aria-label={text.previous} prefix={<ChevronLeft className='rtl:-scale-x-100' />} onClick={() => move(-1)} />
          <Button size='lg' state='neutral' variant='outline' radius='rounded' aria-label={text.next} prefix={<ChevronRight className='rtl:-scale-x-100' />} onClick={() => move(1)} />
        </div>
      }>
      <section
        ref={rail}
        aria-label={text.badge}
        // A region that scrolls has to be reached with the keyboard.
        // oxlint-disable-next-line jsx-a11y/no-noninteractive-tabindex
        tabIndex={0}
        className='bleed flex gap-3 overflow-x-auto py-1 -outline-offset-3 scrollbar-none pointer-coarse:snap-x pointer-coarse:snap-proximity pointer-coarse:scroll-px-6'>
        {(Object.keys(PHOTOS) as (keyof typeof PHOTOS)[]).map((photo) => (
          <a
            key={photo}
            href='#page'
            onClick={() => setLook({ trade: PHOTOS[photo] })}
            draggable={false}
            className='group relative flex h-125 w-[min(286px,76vw)] flex-none snap-start items-end overflow-clip rounded-xl bg-eclipse text-white transition-[scale] duration-160 ease-soft motion-safe:active:scale-[0.985]'>
            <span className='sway absolute inset-y-0 -inset-x-10'>
              <Image src={`/images/photo-${photo}.jpg`} alt={text.items[photo].alt} fill sizes='400px' draggable={false} className='object-cover transition-transform duration-300 ease-soft motion-safe:group-hover:scale-[1.02]' />
            </span>
            <span aria-hidden='true' className='shade absolute inset-x-0 top-2/5 bottom-0' />
            <span className='relative p-6 text-lg leading-[1.45] text-pretty text-snow/82'>
              <strong className='font-semibold text-snow'>{text.items[photo].title}</strong> {text.items[photo].text}
            </span>
          </a>
        ))}
      </section>
    </Section>
  )
}

//#endregion

//#region Helpers

/**
 * The photos of the rail, by the name of their file after `photo-`, and the trade each opens in "Your page".
 */
const PHOTOS: Record<keyof Dictionary['trades']['items'], TradeType> = { hair: 'salon', restaurant: 'restaurant', barber: 'salon', clinic: 'clinic', spa: 'salon', padel: 'court', nails: 'salon' }

/**
 * How far an arrow moves the rail: two cards and their gaps, in pixels.
 */
const STEP = 596

/**
 * How long the rail takes to close most of the distance to its place, in milliseconds.
 */
const GLIDE = 140

/**
 * Finds how far the rail should be for the place of the page.
 * It leaves as its top enters the window and ends as its top reaches that of the window.
 *
 * @param element - The rail
 * @returns The distance from its start, in pixels
 */
function destination(element: Element) {
  const start = window.innerHeight * 0.85
  const progress = (start - element.getBoundingClientRect().top) / start
  return Math.min(1, Math.max(0, progress)) * (element.scrollWidth - element.clientWidth)
}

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
