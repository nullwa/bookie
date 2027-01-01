import { LOCALES, type Dictionary, type Locale } from '@/i18n'

/**
 * The language of the page and its texts.
 */
export interface I18nStore {
  /**
   * The language.
   */
  lang: Locale
  /**
   * Its texts.
   */
  t: Dictionary
}

/**
 * The values outside the provider: the default language, without its texts.
 * Importing them here would make every visitor download the French texts.
 */
export const i18nStore: I18nStore = {
  lang: LOCALES[0],
  t: {} as Dictionary,
}
