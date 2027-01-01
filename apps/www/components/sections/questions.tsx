'use client'

import type { FC } from 'react'

import { CircleQuestionMark, Plus } from 'lucide-react'

import { SectionTitle } from '@/components/shared/section'

import { useI18N } from '@/providers/i18n-provider'

/**
 * The questions owners ask first, the first one open.
 * They are `<details>`: they work without JavaScript, and the browser finds words in closed answers.
 *
 * @returns The section
 */
export const Questions: FC = () => {
  const { t } = useI18N()
  return (
    <section id='questions' className='column grid gap-x-16 py-11 desk:grid-cols-2 desk:py-16'>
      <div>
        <SectionTitle icon={CircleQuestionMark} badge={t.questions.badge} title={t.questions.title} />
      </div>
      <div className='answers border-b border-separator'>
        {t.questions.items.map(({ question, answer }, index) => (
          <details key={question} open={index === 0} className='group border-t border-separator'>
            <summary className='group/summary flex items-center justify-between gap-4 py-[17px] text-lg leading-normal font-medium select-none'>
              {question}
              <Plus size={18} strokeWidth={1.7} className='flex-none text-foreground-muted transition-[rotate,color] duration-200 ease-soft group-open:rotate-45 group-hover/summary:text-eclipse motion-reduce:transition-none' />
            </summary>
            <p className='max-w-[520px] pb-5 text-foreground-muted'>{answer}</p>
          </details>
        ))}
      </div>
    </section>
  )
}
