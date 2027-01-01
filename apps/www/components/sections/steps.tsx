'use client'

import type { FC } from 'react'
import { useEffect, useRef, useState } from 'react'

import { ListOrdered } from 'lucide-react'

import { Accordion, AccordionItem } from '@bookie/ui/accordion'

import { Picture } from '@/components/shared/picture'
import { Section } from '@/components/shared/section'

import { useI18N } from '@/providers/i18n-provider'

//#region Section

/**
 * "How it works": four steps, one of them open, next to the picture of its screen.
 * They follow each other on their own, at the pace of the line under the picture, until the visitor picks one.
 * They wait while the section is out of view, pointed at or focused. With reduced motion the line never moves, so neither do they.
 *
 * @returns The section
 */
export const Steps: FC = () => {
  const { steps } = useI18N().t
  const [current, setCurrent] = useState(0)
  const [picked, setPicked] = useState(false)
  const [seen, setSeen] = useState(false)
  const frame = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!frame.current) return
    const observer = new IntersectionObserver(([entry]) => setSeen(entry.isIntersecting), { threshold: 0.4 })
    observer.observe(frame.current)
    return () => observer.disconnect()
  }, [])

  const pick = (step: string | null) => {
    setPicked(true)
    setCurrent(Number(step))
  }

  return (
    <Section icon={ListOrdered} badge={steps.badge} title={steps.title}>
      <div ref={frame} className='group grid grid-cols-1 gap-3 desk:min-h-99 desk:grid-cols-2 desk:gap-6'>
        <div className='dark'>
          <Accordion variant='separated' size='lg' collapsible={false} value={String(current)} onValueChange={pick}>
            {steps.items.map(({ title, text }, index) => (
              <AccordionItem key={title} value={String(index)} prefix={index + 1} title={title}>
                {text}
              </AccordionItem>
            ))}
          </Accordion>
        </div>
        <div className='relative h-79 min-w-0 overflow-hidden rounded-lg bg-[#0061b8] max-desk:-order-1 desk:h-auto'>
          {PICTURES.map(({ name, sky }, index) => (
            <div key={name} className={`pixels absolute inset-0 grid place-items-center bg-size-[max(100%,580px)] bg-bottom p-4 transition-[opacity,visibility] duration-500 ease-soft desk:p-6 ${sky} ${index === current ? 'z-1' : 'invisible opacity-0'}`}>
              <div
                className={`relative -ms-3.5 -mt-3.5 w-[min(372px,100%-16px)] transition-transform duration-500 ease-soft before:absolute before:-inset-e-4 before:inset-s-4 before:top-4 before:-bottom-4 before:rounded-lg before:bg-white/55 motion-reduce:translate-y-0 motion-reduce:transition-none ${index === current ? '' : 'translate-y-4'}`}>
                <Picture name={name} className='relative w-full' />
              </div>
            </div>
          ))}
          {!picked && (
            <span
              key={current}
              aria-hidden='true'
              onAnimationEnd={() => setCurrent((current + 1) % PICTURES.length)}
              className={`countdown absolute inset-x-0 bottom-0 z-2 h-1 bg-white/80 group-focus-within:[animation-play-state:paused] group-hover:[animation-play-state:paused] ${seen ? '' : '[animation-play-state:paused]'}`}
            />
          )}
        </div>
      </div>
    </Section>
  )
}

//#endregion

//#region Helpers

/**
 * The picture of each step and the ground behind it: the sky darkens from one to the next.
 */
const PICTURES = [
  { name: 'services', sky: 'bg-[#8cc6fe] bg-[url(/images/sky-step-1.png)]' },
  { name: 'times', sky: 'bg-[#2a8bec] bg-[url(/images/sky-step-2.png)]' },
  { name: 'answer', sky: 'bg-[#0050ae] bg-[url(/images/sky-step-3.png)]' },
  { name: 'notices', sky: 'bg-[#003a80] bg-[url(/images/sky-step-4.png)]' },
] as const

//#endregion
