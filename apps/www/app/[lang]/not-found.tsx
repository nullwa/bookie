'use client'

import type { JSX } from 'react'
import { useRouter } from 'next/navigation'

import { Button } from '@bookie/ui/button'

import { useI18N } from '@/providers/i18n-provider'

/**
 * What shows in place of a page that doesn't exist, in the language of the address: a short message, and a link to the home page.
 * An unknown language, such as in `/de`, gets the default one. The document, the theme, the texts, the header and the footer come from the layout.
 *
 * @returns The message
 */
export default function NotFound(): JSX.Element {
  const router = useRouter()
  const { t, lang } = useI18N()

  return (
    <main className='grid min-h-[70vh] place-content-center justify-items-center bg-white text-center'>
      <title>{`${t.problem.missing} · Bookie`}</title>
      <h2>{t.problem.missing}</h2>
      <Button label={t.problem.home} variant={'link'} onClick={() => router.push(`/${lang}`)} />
    </main>
  )
}
