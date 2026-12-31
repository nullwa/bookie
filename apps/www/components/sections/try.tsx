import { useT } from '@/providers/store/i18n'
import { SectionTitle } from '../section'
import { TryDemo } from './try-demo'

/**
 * "Try it": a booking made on a customer's phone, then accepted at the salon's desk.
 *
 * @returns The section
 */
export function Try() {
  const t = useT()
  return (
    <section id='try' className='column py-11 tabular-nums desk:py-16'>
      <SectionTitle icon='tap' badge={t.try.badge} title={t.try.title} />
      <TryDemo />
      <p className='mt-4 text-foreground-muted'>{t.try.note}</p>
    </section>
  )
}
