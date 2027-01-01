'use client'

import type { JSX, ReactNode } from 'react'
import { createContext, useContext } from 'react'
import { i18nStore, type I18nStore } from '@/providers/store/i18n-store'

//#region Provider

/**
 * The props of {@link I18nProvider}: the language, its texts and the page.
 */
interface ComponentProps extends I18nStore {
  children: ReactNode
}

/**
 * Gives the language of the page and its texts to every component in it.
 *
 * @param props - The provider's props
 * @param props.lang - The language
 * @param props.t - Its texts
 * @param props.children - The page
 * @returns The page, with the texts available in it
 */
export function I18nProvider({ lang, t, children }: ComponentProps): JSX.Element {
  return <I18nContext.Provider value={{ lang, t }}>{children}</I18nContext.Provider>
}

//#endregion

//#region Context

/**
 * The language of the page and its texts.
 */
const I18nContext = createContext<I18nStore>(i18nStore)

/**
 * Reads the texts in the language of the page.
 *
 * @returns The texts
 *
 * @example
 * const t = useI18N().t
 * const lang = useI18N().lang
 */
export const useI18N = () => useContext(I18nContext)

//#endregion
