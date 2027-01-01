'use client'

import type { FC } from 'react'

import { Sparkles } from 'lucide-react'

import { Badge } from '@bookie/ui/badge'
import { Button } from '@bookie/ui/button'

import { Picture } from '@/components/shared/picture'
import { useArrival } from '@/components/shared/section'

import { LINKS } from '@/constants/links'
import { MAIN_BUTTON } from '@/constants/styles'

import { useI18N } from '@/providers/i18n-provider'

/**
 * The last section: the invitation to start, next to a first booking.
 *
 * @returns The section
 */
export const Closing: FC = () => {
  const { t } = useI18N()
  const { closing: text } = t
  const words = useArrival<HTMLDivElement>()
  const picture = useArrival<HTMLDivElement>()

  return (
    <section className='flutes bleed flex flex-col items-center gap-7 overflow-hidden py-11 text-white desk:flex-row desk:justify-center desk:gap-14 desk:py-15 **:focus-visible:outline-white'>
      <div ref={words} className='flex min-w-0 flex-col items-center gap-4 text-center desk:flex-[0_1_576px] desk:items-start desk:gap-5 desk:text-start'>
        <Badge state='brand' variant='filled' size='lg' radius='sm' label={text.badge} prefix={<Sparkles size={16} />} className='flex border-white/10 bg-white/10 text-snow' />
        <h2 className='max-w-150 text-4xl leading-[1.05] tracking-[-0.035em] text-balance desk:text-5xl desk:leading-[1.05] rtl:leading-tight rtl:tracking-normal'>
          {text.title[0]} <span className='block text-[#cfe7ff]'>{text.title[1]}</span>
        </h2>
        <p className='text-xl leading-normal'>{text.text}</p>
        <div className='flex flex-wrap justify-center gap-2.5 desk:mt-2'>
          <Button {...MAIN_BUTTON} state='neutral' variant='outline' label={t.actions.signUp} onClick={() => location.assign(LINKS.signUp)} />
          <div className='dark'>
            <Button {...MAIN_BUTTON} variant='ghost' label={t.actions.try} onClick={() => location.assign('#try')} />
          </div>
        </div>
      </div>

      <div ref={picture} className='w-full max-w-130 min-w-0 rounded-xl shadow-[0_0_0_7px_rgb(255_255_255/0.5),0_24px_60px_rgb(12_34_60/0.18)] desk:flex-[0_1_520px]'>
        <Picture name='closing' className='w-full' />
      </div>
    </section>
  )
}
