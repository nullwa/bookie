'use client'

import type { FC } from 'react'

import { Palette } from 'lucide-react'

import { SectionTitle } from '@/components/shared/section'
import { Customiser } from '@/components/sections/customiser'

import { useI18N } from '@/providers/i18n-provider'

/**
 * "Your page": an example booking page the visitor can change.
 * It fills the window, with its content in the middle. It's taller when the content needs more room.
 *
 * @returns The section
 */
export const YourPage: FC = () => {
  const { t } = useI18N()
  return (
    <section id='page' className='flex min-h-screen items-center bg-mist tabular-nums'>
      <div className='column py-11 desk:py-16'>
        <SectionTitle icon={Palette} badge={t.page.badge} title={t.page.title} />
        <Customiser />
      </div>
    </section>
  )
}
