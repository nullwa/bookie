'use client'

import type { FC } from 'react'

import { Check, Tag } from 'lucide-react'

import { Grid, SectionTitle, Tile } from '@/components/shared/section'

import { LINKS } from '@/constants/links'

import { useI18N } from '@/providers/i18n-provider'

//#region Section

/**
 * The three plans, side by side.
 *
 * @returns The section
 */
export const Pricing: FC = () => {
  const { pricing: text } = useI18N().t
  return (
    <section id='pricing' className='bg-mist'>
      <div className='column py-11 desk:py-16'>
        <SectionTitle icon={Tag} badge={text.badge} title={text.title} />
        <Grid>
          <Plan {...text.standard} period={text.month} href={LINKS.signUp} />
          <Plan {...text.pro} period={text.month} href={LINKS.signUp} featured />
          <Plan {...text.enterprise} href={LINKS.contact} tone='outline' />
        </Grid>
      </div>
    </section>
  )
}

//#endregion

//#region Helpers

/**
 * The content of a {@link Plan}.
 */
interface PlanProps {
  /**
   * The name of the plan.
   */
  name: string
  /**
   * Who it's for.
   */
  text: string
  /**
   * Its price, or how to get one.
   */
  price: string
  /**
   * What the price pays for, such as a month.
   */
  period?: string
  /**
   * The text of its button.
   */
  action: string
  /**
   * Where the button leads.
   */
  href: string
  /**
   * What the plan includes.
   */
  items: string[]
  /**
   * Benefits still to decide, shown in a dashed frame.
   */
  missing?: string[]
  /**
   * The look of its button on white.
   */
  tone?: keyof typeof TONES
  /**
   * Whether it stands on blue. It's on white when left out.
   */
  featured?: boolean
}

/**
 * The colours of a {@link Plan}'s button on white.
 */
const TONES = {
  dark: 'border-eclipse bg-eclipse text-snow hover:brightness-160',
  outline: 'border-edge text-eclipse hover:bg-mist',
}

/**
 * A plan: its name, its price, its button and what it includes.
 *
 * @param props - The content of the plan
 * @returns The tile
 */
const Plan: FC<PlanProps> = ({ name, text, price, period, action, href, items, missing = [], tone = 'dark', featured = false }) => {
  const muted = featured ? '' : 'text-foreground-muted'
  return (
    <Tile span={4} className={`gap-6 p-6 ${featured ? 'bg-brand text-white' : 'bg-white'}`}>
      <div>
        <h3 className='text-lg leading-normal tracking-normal'>{name}</h3>
        <p className={`mt-1 ${muted}`}>{text}</p>
      </div>
      <p className='flex items-baseline gap-2'>
        <span className='text-4xl leading-[1.2] font-semibold tracking-[-0.025em] whitespace-nowrap rtl:tracking-normal'>{price}</span>
        {period && <span className={muted}>{period}</span>}
      </p>
      <a href={href} className={`inline-block rounded-full border text-center font-medium whitespace-nowrap transition-[scale,background-color,filter] duration-150 ease-soft select-none motion-safe:active:scale-97 px-6 py-[13px] ${featured ? 'border-white bg-white text-eclipse hover:brightness-93' : TONES[tone]}`}>
        {action}
      </a>
      <ul className='grid gap-[11px]'>
        {[...items, ...missing].map((item, index) => (
          <li key={item} className='flex items-start gap-2.5'>
            <Check size={16} strokeWidth={2.2} className={`mt-[3px] flex-none ${featured ? '' : 'text-[#0061b8]'}`} />
            <span className={index < items.length ? '' : 'rounded-md border border-dashed border-white/60 px-2 py-px'}>{item}</span>
          </li>
        ))}
      </ul>
    </Tile>
  )
}

//#endregion
