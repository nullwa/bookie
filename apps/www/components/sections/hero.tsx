'use client'

import type { CSSProperties, FC } from 'react'
import { preload } from 'react-dom'

import { Button } from '@bookie/ui/button'

import { Picture } from '@/components/shared/picture'

import { MAIN_BUTTON } from '@/constants/styles'

import { useI18N } from '@/providers/i18n-provider'

//#region Section

/**
 * The first screen: the slogan over the clouds, the two actions, and the calendar of an example salon.
 * The space at its top is for the header, which the layout puts over it.
 *
 * @returns The section
 */
export const Hero: FC = () => {
  const { t } = useI18N()
  preload('/images/hero-clouds.jpg', { as: 'image', fetchPriority: 'high' })
  const { first, second } = t.hero.title

  return (
    <section id='top' className='clouds relative h-229 overflow-hidden text-white'>
      <div className='relative column flex flex-col items-center gap-5.5 pt-30.25 pb-21 text-center'>
        <h1 className='text-4xl leading-[1.14] tracking-[-0.035em] desk:text-6xl desk:leading-[1.14] rtl:tracking-normal'>
          <span style={from(20)} className='enter block [--blur:8px]'>
            {first[0]}{' '}
            <svg viewBox='0 0 116 59.19' fill='none' aria-hidden='true' className={`${PILL} bg-[#f3f4f6]`}>
              <circle cx='34.4' cy='29.6' r='29.6' fill='#fff' />
              <circle cx='34.4' cy='29.6' r='24.86' stroke='#242424' strokeWidth='2.37' strokeDasharray='.533 2.0703' strokeDashoffset='.2665' opacity='.55' />
              <circle cx='34.4' cy='29.6' r='23.38' stroke='#242424' strokeWidth='5.33' strokeDasharray='1.539 10.7027' strokeDashoffset='.77' />
              <path d='M24.6 22.7L34.4 29.6L50 20.6' stroke='#242424' strokeWidth='3.6' strokeLinecap='round' strokeLinejoin='round' />
              <circle cx='88' cy='29.6' r='19' fill='#0272d5' />
              <path d='M79.5 30.2l6 6L97 24' stroke='#fff' strokeWidth='4' strokeLinecap='round' strokeLinejoin='round' />
            </svg>{' '}
            {first[1]}
          </span>{' '}
          <span style={from(20, 110)} className='enter block [--blur:8px]'>
            {second[0]} <span aria-hidden='true' className={`${PILL} bg-[url(/images/photo-hair.jpg)] bg-cover bg-position-[50%_32%]`} /> {second[1]}
          </span>
        </h1>
        <p style={from(10, 220)} className='enter max-w-135 text-xl leading-normal text-pretty'>
          {t.meta.description}
        </p>
        <div style={from(8, 290)} className='enter mt-1.5 flex flex-wrap justify-center gap-2.5'>
          <Button {...MAIN_BUTTON} label={t.actions.signUp} onClick={() => location.assign('#pricing')} />
          <Button {...MAIN_BUTTON} state='neutral' variant='outline' label={t.actions.try} onClick={() => location.assign('#try')} />
        </div>
      </div>

      <div className='settle relative column'>
        <div style={from(24, 360)} className='enter rounded-[15px] bg-white/38 p-1.75 shadow-[0_40px_90px_rgb(7_28_52/0.32),0_0_0_1px_rgb(255_255_255/0.3)]'>
          <Picture name='hero' eager className='w-full' />
        </div>
      </div>
      <div aria-hidden='true' className='melt pointer-events-none absolute inset-x-0 bottom-0 h-37.5' />
    </section>
  )
}

//#endregion

//#region Helpers

/**
 * The classes of the small pictures inside the slogan. They leave it on phones.
 */
const PILL = 'me-[0.24em] hidden h-[0.74em] w-[1.45em] rounded-[0.2em] align-[-0.02em] shadow-[0_0_0_0.04em_#fff] desk:inline-block'

/**
 * Sets how a part arrives with the page.
 *
 * @param distance - How far below its place it starts, in pixels
 * @param delay - When it starts, in milliseconds
 * @returns The style read by the `enter` class
 */
function from(distance: number, delay = 0) {
  return { '--from': `${distance}px`, 'animationDelay': `${delay}ms` } as CSSProperties
}

//#endregion
