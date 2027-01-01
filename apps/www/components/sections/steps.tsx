'use client'

import type { FC } from 'react'
import { useId, useState } from 'react'

import { ListOrdered } from 'lucide-react'

import { Picture } from '@/components/shared/picture'
import { Section } from '@/components/shared/section'

import { useI18N } from '@/providers/i18n-provider'

/**
 * The picture of each step and the ground behind it: the sky darkens from one to the next.
 */
const PICTURES = [
  { name: 'services', sky: 'bg-[#8cc6fe] bg-[url(/images/sky-step-1.png)]' },
  { name: 'times', sky: 'bg-[#2a8bec] bg-[url(/images/sky-step-2.png)]' },
  { name: 'answer', sky: 'bg-[#0050ae] bg-[url(/images/sky-step-3.png)]' },
  { name: 'notices', sky: 'bg-[#003a80] bg-[url(/images/sky-step-4.png)]' },
] as const

/**
 * "How it works": four steps, one of them open, next to the picture of its screen.
 *
 * @returns The section
 */
export const Steps: FC = () => {
  const { steps } = useI18N().t
  const [current, setCurrent] = useState(0)
  const id = useId()

  return (
    <Section icon={ListOrdered} badge={steps.badge} title={steps.title}>
      <div className='grid grid-cols-1 gap-3 desk:h-99 desk:grid-cols-2 desk:gap-6'>
        <ol className='flex min-w-0 flex-col gap-1.5 desk:gap-3'>
          {steps.items.map(({ title, text }, index) => {
            const open = index === current
            return (
              <li
                key={title}
                className={`overflow-hidden rounded-lg bg-eclipse text-snow transition-[flex-grow,background-color] duration-260 ease-soft motion-reduce:transition-none max-desk:flex-none desk:min-h-18.5 desk:flex-[0_1_74px] ${open ? 'desk:grow' : 'hover:bg-[#2c2c2f]'}`}>
                <h3 className='text-lg leading-normal tracking-normal'>
                  <button
                    type='button'
                    aria-expanded={open}
                    aria-controls={`${id}-${index}`}
                    onClick={() => setCurrent(index)}
                    className='flex h-14 w-full cursor-pointer items-center gap-3.5 rounded-lg px-5 text-start font-medium -outline-offset-5 select-none desk:h-18.5'>
                    <i className={`h-4.5 w-0.5 flex-none rounded-xs transition-colors duration-200 ${open ? 'bg-sky' : 'bg-[#46464c]'}`} />
                    {title}
                    <span className='ms-auto text-base font-normal text-[#9f9fa9]'>{index + 1}</span>
                  </button>
                </h3>
                <p
                  id={`${id}-${index}`}
                  className={`-mt-1.5 max-w-120 ps-9 pe-5 pb-4.5 text-lg leading-normal text-balance text-[#b1b1b9] transition-[opacity,visibility] desk:pb-6 ${open ? 'opacity-100 delay-60 duration-220' : 'invisible opacity-0 duration-160 max-desk:hidden'}`}>
                  {text}
                </p>
              </li>
            )
          })}
        </ol>
        <div className='relative h-79 min-w-0 overflow-hidden rounded-lg bg-[#0061b8] max-desk:-order-1 desk:h-auto'>
          {PICTURES.map(({ name, sky }, index) => (
            <div key={name} className={`pixels group absolute inset-0 grid place-items-center bg-size-[max(100%,580px)] bg-bottom p-4 transition-[opacity,visibility] duration-240 desk:p-6 ${sky} ${index === current ? 'z-1' : 'invisible opacity-0'}`}>
              <div
                className={`relative -ms-3.5 -mt-3.5 w-[min(372px,100%-16px)] transition-transform duration-300 ease-soft before:absolute before:-inset-e-4 before:inset-s-4 before:top-4 before:-bottom-4 before:rounded-lg before:bg-white/55 motion-reduce:translate-y-0 motion-reduce:transition-none ${index === current ? '' : 'translate-y-2'}`}>
                <Picture name={name} className='relative w-full' />
              </div>
            </div>
          ))}
        </div>
      </div>
    </Section>
  )
}
