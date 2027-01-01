import '@/app/globals.css'
import type { Metadata } from 'next'

import { Problem } from '@/components/shared/problem'
import { BRAND } from '@/config/brand'
import { FORMATS, toLocale } from '@/i18n'
import { getDictionary } from '@/i18n/dictionaries'

import { I18nProvider } from '@/providers/i18n-provider'
import { ThemeProvider } from '@bookie/ui/theme'

/**
 * The icon of the tab, which depends on the environment.
 */
export const metadata: Metadata = { icons: { icon: BRAND.icon } }

/**
 * What shows in place of a page that doesn't exist, in the default language.
 *
 * @returns The message
 */
export default function GlobalNotFound() {
  const lang = toLocale(undefined)

  return (
    <html lang={lang} dir={lang === 'ar' ? 'rtl' : 'ltr'} data-scroll-behavior='smooth' className='antialiased'>
      <body className='flex min-h-screen flex-col overflow-x-clip'>
        <ThemeProvider size='normal' radius='soft' locale={FORMATS[lang]}>
          <I18nProvider lang={lang} t={getDictionary(lang)}>
            <Problem missing />
          </I18nProvider>
        </ThemeProvider>
      </body>
    </html>
  )
}
