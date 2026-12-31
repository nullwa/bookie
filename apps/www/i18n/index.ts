import { ar } from './languages/ar'
import { en } from './languages/en'
import { fr } from './languages/fr'

//#region Languages

/**
 * The languages of the website, the default one first.
 * Each is the first part of its address: `/fr`, `/ar`, `/en`.
 */
export const LOCALES = ['fr', 'ar', 'en'] as const

/**
 * One of the languages in {@link LOCALES}.
 */
export type Locale = (typeof LOCALES)[number]

/**
 * How each language writes numbers and dates.
 * Arabic is the one of Tunisia, which writes digits as 0 to 9, like the texts of the website.
 */
export const FORMATS: Record<Locale, string> = { fr: 'fr-TN', ar: 'ar-TN', en: 'en-US' }

//#endregion

//#region Texts

/**
 * Every text of the website in one language.
 * French sets the shape, so a text missing from another language is a type error.
 */
export type Dictionary = typeof fr

/**
 * The texts of each language.
 */
const DICTIONARIES: Record<Locale, Dictionary> = { fr, ar, en }

/**
 * Reads the texts of one language.
 * A component reads those of its page with `useT`.
 *
 * @param locale - The language
 * @returns Its texts
 */
export function getDictionary(locale: Locale): Dictionary {
  return DICTIONARIES[locale]
}

//#endregion

//#region Helpers

/**
 * Checks that a part of an address is a language of the website.
 *
 * @param value - The text to check
 * @returns `true` if it's in {@link LOCALES}, `false` otherwise
 */
export function isLocale(value: string): value is Locale {
  return (LOCALES as readonly string[]).includes(value)
}

/**
 * Turns the `lang` part of an address into a language.
 *
 * @param value - The text, if there is one
 * @returns The language, or the default one if it's missing or unknown
 */
export function toLocale(value: string | undefined): Locale {
  return value && isLocale(value) ? value : LOCALES[0]
}

//#endregion
