import '@/styles/main.css'

import type { JSX } from 'react'
import type { Metadata } from 'next'
import { preload } from 'react-dom'

import { ThemeProvider } from '@bookie/ui/theme'

import { Footer } from '@/components/sections/footer'
import { Header } from '@/components/sections/header'

import { BRAND } from '@/constants/brand'
import { FORMATS, toLocale } from '@/i18n'
import { getDictionary } from '@/i18n/dictionaries'

import { I18nProvider } from '@/providers/i18n-provider'
import { LookProvider } from '@/providers/look-provider'

/**
 * The icon of the tab, which depends on the environment.
 */
export const metadata: Metadata = { icons: { icon: BRAND.icon } }

/**
 * What every page of a language shares: the document, its texts, its theme, the header and the footer.
 * The header lies over the top of the page, so a page leaves it room.
 *
 * @param props - The layout's props
 * @param props.params - The `lang` part of the address. An unknown one, such as in `/de`, only reaches the message of a missing page, in the default language
 * @param props.children - The page
 * @returns The page, in its document
 */
export default async function RootLayout({ params, children }: LayoutProps<'/[lang]'>): Promise<JSX.Element> {
  preload(new URL('@fontsource-variable/geist/files/geist-latin-wght-normal.woff2', import.meta.url).href, { as: 'font', type: 'font/woff2', crossOrigin: 'anonymous' })

  const lang = toLocale((await params).lang)

  return (
    <html lang={lang} dir={lang === 'ar' ? 'rtl' : 'ltr'} data-scroll-behavior='smooth' className='antialiased'>
      <body className='flex min-h-screen flex-col overflow-x-clip'>
        <ThemeProvider size='normal' radius='soft' locale={FORMATS[lang]}>
          <I18nProvider lang={lang} t={getDictionary(lang)}>
            <LookProvider>
              <Header />
              {children}
              <Footer />
            </LookProvider>
          </I18nProvider>
        </ThemeProvider>
      </body>
    </html>
  )
}
