'use client'

import type { FC } from 'react'

import { Check, Tag } from 'lucide-react'

import { Button } from '@bookie/ui/button'

import { Grid, Section, Tile } from '@/components/shared/section'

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
  // `missing` is the benefits still to decide, shown in a dashed frame.
  const plans = [
    { ...text.standard, period: text.month, href: LINKS.signUp, missing: [], look: LOOKS.dark },
    { ...text.pro, period: text.month, href: LINKS.signUp, look: LOOKS.featured },
    { ...text.enterprise, period: '', href: LINKS.contact, missing: [], look: LOOKS.outline },
  ]

  return (
    <Section id='pricing' icon={Tag} badge={text.badge} title={text.title} className='bg-mist'>
      <Grid>
        {plans.map(({ name, text: audience, price, period, action, href, items, missing, look }) => (
          <Tile key={name} span={4} className={`gap-6 p-6 ${look.tile}`}>
            <div>
              <h3 className='text-lg leading-normal tracking-normal'>{name}</h3>
              <p className={`mt-1 ${look.muted}`}>{audience}</p>
            </div>
            <p className='flex items-baseline gap-2'>
              <span className='text-4xl leading-[1.2] font-semibold tracking-[-0.025em] whitespace-nowrap rtl:tracking-normal'>{price}</span>
              {period && <span className={look.muted}>{period}</span>}
            </p>
            <Button size='lg' radius='rounded' {...look.button} label={action} onClick={() => location.assign(href)} />
            <ul className='grid gap-[11px]'>
              {[...items, ...missing].map((item, index) => (
                <li key={item} className='flex items-start gap-2.5'>
                  <Check size={16} strokeWidth={2.2} className={`mt-[3px] flex-none ${look.check}`} />
                  <span className={index < items.length ? '' : 'rounded-md border border-dashed border-white/60 px-2 py-px'}>{item}</span>
                </li>
              ))}
            </ul>
          </Tile>
        ))}
      </Grid>
    </Section>
  )
}

//#endregion

//#region Helpers

/**
 * The classes of a plan on white.
 */
const WHITE = { tile: 'bg-white', muted: 'text-foreground-muted', check: 'text-[#0061b8]' }

/**
 * The look of a plan and its button: a dark one, an outlined one, or a white one on blue to stand out.
 */
const LOOKS = {
  dark: { ...WHITE, button: {} },
  outline: { ...WHITE, button: { state: 'neutral', variant: 'outline' } },
  featured: { tile: 'bg-brand text-white [--frame:transparent] [--frame-hover:#003a80]', muted: '', check: '', button: { state: 'neutral', variant: 'outline' } },
} as const

//#endregion
