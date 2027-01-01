import type { Dictionary, Locale } from '@/i18n'
import { ar } from '@/i18n/languages/ar'
import { en } from '@/i18n/languages/en'
import { fr } from '@/i18n/languages/fr'

/**
 * The texts of each language.
 */
const DICTIONARIES: Record<Locale, Dictionary> = { fr, ar, en }

/**
 * Reads the texts of one language. Only the server calls it: a browser would download the three languages.
 * A component reads the texts of its page with `useI18N`.
 *
 * @param locale - The language
 * @returns Its texts
 */
export function getDictionary(locale: Locale): Dictionary {
  return DICTIONARIES[locale]
}
