import { useT } from '@/providers/store/i18n'
import { SectionTitle } from '../section'
import { TradesRail } from './trades-rail'

/**
 * The trades Bookie is made for, in a row of photos. Each opens "Your page" for that trade.
 *
 * @returns The section
 */
export function Trades() {
  const { trades: text } = useT()

  return (
    <section id='trades' className='overflow-hidden py-11 desk:py-16'>
      <TradesRail heading={<SectionTitle icon='briefcase' badge={text.badge} title={text.title} />} />
    </section>
  )
}
