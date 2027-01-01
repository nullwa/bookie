'use client'

import { useI18N } from '@/providers/i18n-provider'
import { Button } from '@bookie/ui/button'
import { useRouter } from 'next/navigation'

/**
 * What shows in place of a page that doesn't exist or that failed: a short message, and a link to the home page.
 *
 * @param props - The message's props
 * @param props.missing - Whether the page doesn't exist. It failed otherwise
 * @returns The message
 */
export function Problem({ missing = false }: { missing?: boolean }) {
  const router = useRouter()
  const { t, lang } = useI18N()
  const message = missing ? t.problem.missing : t.problem.failed

  return (
    <main className='grid flex-1 place-content-center justify-items-center text-center'>
      <title>{`${message} · Bookie`}</title>
      <h2>{message}</h2>
      <Button label={t.problem.home} variant={'link'} onClick={() => router.push(`/${lang}`)} />
    </main>
  )
}
