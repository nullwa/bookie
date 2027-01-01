'use client'

import type { FC } from 'react'

import { Sparkles } from 'lucide-react'

import { Badge } from '@bookie/ui/badge'

import { Picture } from '@/components/shared/picture'

import { LINKS } from '@/constants/links'

import { useI18N } from '@/providers/i18n-provider'

/**
 * The last section: the invitation to start, next to a first booking.
 *
 * @returns The section
 */
export const Closing: FC = () => {
  const { t } = useI18N()
  const { closing: text } = t
  return (
    <section className='flutes bleed flex flex-col items-center gap-7 overflow-hidden py-11 text-white desk:flex-row desk:justify-center desk:gap-14 desk:py-15 **:focus-visible:outline-white'>
      <div className='flex min-w-0 flex-col items-center gap-4 text-center desk:flex-[0_1_576px] desk:items-start desk:gap-5 desk:text-start'>
        <Badge state='brand' variant='filled' size='lg' radius='sm' label={text.badge} prefix={<Sparkles size={16} />} className='flex border-white/10 bg-white/10 text-snow' />
        <h2 className='max-w-150 text-4xl leading-[1.05] tracking-[-0.035em] text-balance desk:text-5xl desk:leading-[1.05] rtl:leading-tight rtl:tracking-normal'>
          {text.title[0]} <span className='block text-[#cfe7ff]'>{text.title[1]}</span>
        </h2>
        <p className='text-xl leading-normal'>{text.text}</p>
        <div className='flex flex-wrap justify-center gap-2.5 desk:mt-2'>
          <a href={LINKS.signUp} className='inline-block rounded-full border text-center font-medium whitespace-nowrap transition-[scale,background-color,filter] duration-150 ease-soft select-none motion-safe:active:scale-97 border-white bg-white text-eclipse hover:brightness-93 px-6 py-[13px]'>
            {t.actions.signUp}
          </a>
          <a href='#try' className='inline-block rounded-full border text-center font-medium whitespace-nowrap transition-[scale,background-color,filter] duration-150 ease-soft select-none motion-safe:active:scale-97 border-white/60 text-white hover:bg-white/14 px-6 py-[13px]'>
            {t.actions.try}
          </a>
        </div>
      </div>

      <div className='w-full max-w-130 min-w-0 rounded-xl shadow-[0_0_0_7px_rgb(255_255_255/0.5),0_24px_60px_rgb(12_34_60/0.18)] desk:flex-[0_1_520px]'>
        <Picture name='closing' className='w-full' />
      </div>
    </section>
  )
}
