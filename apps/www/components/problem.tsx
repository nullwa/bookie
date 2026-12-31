import { useParams } from 'react-router'
import { getDictionary, toLocale } from '@/i18n'

/**
 * What shows in place of a page that doesn't exist or that failed: a short message, and a link to the home page.
 * It reads its texts without a provider, because it also stands in for one that failed.
 * It sets its own language and direction, because the host answers unknown addresses with a document in French.
 *
 * @param props - The message's props
 * @param props.missing - Whether the page doesn't exist. It failed otherwise
 * @returns The message
 */
export function Problem({ missing = false }: { missing?: boolean }) {
  const lang = toLocale(useParams().lang)
  const { problem } = getDictionary(lang)
  const message = missing ? problem.missing : problem.failed

  return (
    <main lang={lang} dir={lang === 'ar' ? 'rtl' : 'ltr'} className='grid flex-1 place-content-center justify-items-center gap-4 bg-white p-6 text-center font-sans'>
      <title>{`${message} · Bookie`}</title>
      <h1 className='text-3xl leading-[1.2] tracking-[-0.025em] rtl:tracking-normal'>{message}</h1>
      <a href={`/${lang}`} className='py-2.5 font-medium underline underline-offset-4'>
        {problem.home}
      </a>
    </main>
  )
}
