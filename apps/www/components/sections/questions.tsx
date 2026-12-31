import { useT } from '@/providers/store/i18n'
import { Icon } from '../icon'
import { SectionTitle } from '../section'

/**
 * The questions owners ask first, the first one open.
 * They are `<details>`: they work without JavaScript, and the browser finds words in closed answers.
 *
 * @returns The section
 */
export function Questions() {
  const t = useT()
  return (
    <section id='questions' className='column grid gap-x-16 py-11 desk:grid-cols-2 desk:py-16'>
      <div>
        <SectionTitle icon='help' badge={t.questions.badge} title={t.questions.title} />
      </div>
      <div className='answers border-b border-separator'>
        {t.questions.items.map(({ question, answer }, index) => (
          <details key={question} open={index === 0} className='group border-t border-separator'>
            <summary className='group/summary flex items-center justify-between gap-4 py-[17px] text-lg leading-normal font-medium select-none'>
              {question}
              <Icon name='plus' size={18} stroke={1.7} className='text-foreground-muted transition-[rotate,color] duration-200 ease-soft group-open:rotate-45 group-hover/summary:text-eclipse motion-reduce:transition-none' />
            </summary>
            <p className='max-w-[520px] pb-5 text-foreground-muted'>{answer}</p>
          </details>
        ))}
      </div>
    </section>
  )
}
