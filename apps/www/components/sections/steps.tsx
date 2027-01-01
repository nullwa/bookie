import { useT } from '@/providers/store/i18n'
import { SectionTitle } from '../section'
import { StepsPlayer } from './steps-player'

/**
 * "How it works": four steps, each with a picture of its screen.
 *
 * @returns The section
 */
export function Steps() {
  const { steps } = useT()
  return (
    <section className='column py-11 desk:py-16'>
      <SectionTitle icon='steps' badge={steps.badge} title={steps.title} />
      <StepsPlayer />
    </section>
  )
}
