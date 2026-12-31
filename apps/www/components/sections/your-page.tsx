import { useT } from '@/providers/store/i18n'
import { SectionTitle } from '../section'
import { Customiser } from './customiser'

/**
 * "Your page": an example booking page the visitor can change.
 *
 * @returns The section
 */
export function YourPage() {
  const t = useT()
  return (
    <section id='page' className='bg-mist tabular-nums'>
      <div className='column py-11 desk:py-16'>
        <SectionTitle icon='palette' badge={t.page.badge} title={t.page.title} />
        <Customiser />
      </div>
    </section>
  )
}
