'use client'

import { ListOrdered } from 'lucide-react'
import { useI18N } from '@/providers/i18n-provider'
import { SectionTitle } from '@/components/shared/section'
import { StepsPlayer } from '@/components/sections/steps-player'

/**
 * "How it works": four steps, each with a picture of its screen.
 *
 * @returns The section
 */
export function Steps() {
  const { steps } = useI18N().t
  return (
    <section className='column py-11 desk:py-16'>
      <SectionTitle icon={ListOrdered} badge={steps.badge} title={steps.title} />
      <StepsPlayer />
    </section>
  )
}
