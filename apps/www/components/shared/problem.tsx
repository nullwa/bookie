'use client'

import type { FC } from 'react'
import { useRouter } from 'next/navigation'

import { Button } from '@bookie/ui/button'

import { useI18N } from '@/providers/i18n-provider'

/**
 * The props of {@link Problem}.
 */
interface ComponentProps {
  /**
   * Whether the page doesn't exist. It failed otherwise.
   */
  missing?: boolean
}

/**
 * What shows in place of a page that doesn't exist or that failed: a short message, and a link to the home page.
 *
 * @param props - The message's props
 * @returns The message
 */
export const Problem: FC<ComponentProps> = ({ missing = false }) => {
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
