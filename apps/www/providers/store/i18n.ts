import { createContext, use } from 'react'
import type { Dictionary, Locale } from '@/i18n'

//#region Store

/**
 * The language of the page and its texts, or `null` outside the provider.
 */
export const I18nContext = createContext<{ lang: Locale; t: Dictionary } | null>(null)

/**
 * Reads the texts in the language of the page.
 *
 * @returns The texts
 * @throws {Error} If there is no `I18nProvider` around the component
 *
 * @example
 * const t = useT()
 */
export function useT() {
  return useI18n().t
}

/**
 * Reads the language of the page.
 *
 * @returns The language
 * @throws {Error} If there is no `I18nProvider` around the component
 */
export function useLang() {
  return useI18n().lang
}

//#endregion

//#region Helpers

/**
 * Reads the language and the texts together.
 *
 * @returns Both
 * @throws {Error} If there is no `I18nProvider` around the component
 */
function useI18n() {
  const i18n = use(I18nContext)
  if (!i18n) throw new Error('useT and useLang need an I18nProvider around the component.')
  return i18n
}

//#endregion
