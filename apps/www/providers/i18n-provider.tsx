import { useMemo, type ReactNode } from 'react'
import { getDictionary, type Locale } from '@/i18n'
import { I18nContext } from './store/i18n'

/**
 * Gives the language of the page and its texts to every component in it.
 *
 * @param props - The provider's props
 * @param props.lang - The language
 * @param props.children - The page
 * @returns The page, with the texts available in it
 */
export function I18nProvider({ lang, children }: { lang: Locale; children: ReactNode }) {
  const value = useMemo(() => ({ lang, t: getDictionary(lang) }), [lang])
  return <I18nContext value={value}>{children}</I18nContext>
}
