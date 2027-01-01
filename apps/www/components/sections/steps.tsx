'use client'

import type { FC } from 'react'

import { ListOrdered } from 'lucide-react'

import { SectionTitle } from '@/components/shared/section'
import { StepsPlayer } from '@/components/sections/steps-player'

import { useI18N } from '@/providers/i18n-provider'

/**
 * "How it works": four steps, each with a picture of its screen.
 *
 * @returns The section
 */
export const Steps: FC = () => {
  const { steps } = useI18N().t
  return (
    <section className='column py-11 desk:py-16'>
      <SectionTitle icon={ListOrdered} badge={steps.badge} title={steps.title} />
      <StepsPlayer />
    </section>
  )
}
