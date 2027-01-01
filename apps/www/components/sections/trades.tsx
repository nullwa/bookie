'use client'

import { BriefcaseBusiness } from 'lucide-react'
import { useI18N } from '@/providers/i18n-provider'
import { SectionTitle } from '@/components/shared/section'
import { TradesRail } from '@/components/sections/trades-rail'

/**
 * The trades Bookie is made for, in a row of photos. Each opens "Your page" for that trade.
 *
 * @returns The section
 */
export function Trades() {
  const { trades: text } = useI18N().t

  return (
    <section id='trades' className='overflow-hidden py-11 desk:py-16'>
      <TradesRail heading={<SectionTitle icon={BriefcaseBusiness} badge={text.badge} title={text.title} />} />
    </section>
  )
}
