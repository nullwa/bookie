'use client'

import { Pointer } from 'lucide-react'
import { useI18N } from '@/providers/i18n-provider'
import { SectionTitle } from '@/components/shared/section'
import { TryDemo } from '@/components/sections/try-demo'

/**
 * "Try it": a booking made on a customer's phone, then accepted at the salon's desk.
 *
 * @returns The section
 */
export function Try() {
  const { t } = useI18N()
  return (
    <section id='try' className='column py-11 tabular-nums desk:py-16'>
      <SectionTitle icon={Pointer} badge={t.try.badge} title={t.try.title} />
      <TryDemo />
      <p className='mt-4 text-foreground-muted'>{t.try.note}</p>
    </section>
  )
}
