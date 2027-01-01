'use client'

import type { FC } from 'react'

import { CircleQuestionMark } from 'lucide-react'

import { Accordion, AccordionItem } from '@bookie/ui/accordion'

import { Section } from '@/components/shared/section'

import { useI18N } from '@/providers/i18n-provider'

/**
 * The questions owners ask first, one open at a time, the first one to begin with.
 *
 * @returns The section
 */
export const Questions: FC = () => {
  const { t } = useI18N()
  return (
    <Section id='questions' icon={CircleQuestionMark} badge={t.questions.badge} title={t.questions.title} layout='split'>
      <Accordion size='lg' indicator='plus' defaultValue={t.questions.items[0].question}>
        {t.questions.items.map(({ question, answer }) => (
          <AccordionItem key={question} value={question} title={question}>
            {answer}
          </AccordionItem>
        ))}
      </Accordion>
    </Section>
  )
}
