'use client'

import type { FC } from 'react'

import { Pointer } from 'lucide-react'

import { SectionTitle } from '@/components/shared/section'
import { TryDemo } from '@/components/sections/try-demo'

import { useI18N } from '@/providers/i18n-provider'

/**
 * "Try it": a booking made on a customer's phone, then accepted at the salon's desk.
 *
 * @returns The section
 */
export const Try: FC = () => {
  const { t } = useI18N()
  return (
    <section id='try' className='column py-11 tabular-nums desk:py-16'>
      <SectionTitle icon={Pointer} badge={t.try.badge} title={t.try.title} />
      <TryDemo />
      <p className='mt-4 text-foreground-muted'>{t.try.note}</p>
    </section>
  )
}
