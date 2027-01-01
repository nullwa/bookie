import type { JSX } from 'react'
import type { Metadata } from 'next'
import { notFound } from 'next/navigation'

import { BeforeAfter } from '@/components/sections/before-after'
import { Closing } from '@/components/sections/closing'
import { Features } from '@/components/sections/features'
import { Footer } from '@/components/sections/footer'
import { Hero } from '@/components/sections/hero'
import { Pricing } from '@/components/sections/pricing'
import { Questions } from '@/components/sections/questions'
import { Steps } from '@/components/sections/steps'
import { Trades } from '@/components/sections/trades'
import { Try } from '@/components/sections/try'
import { YourPage } from '@/components/sections/your-page'

import { isLocale } from '@/i18n'
import { getDictionary } from '@/i18n/dictionaries'

import { LookProvider } from '@/providers/look-provider'

/**
 * Sets the title of the tab, and the text under it in search results.
 *
 * @param props - The page's props
 * @param props.params - The `lang` part of the address
 * @returns The title and the description, or nothing for an unknown language: the missing page sets its own
 */
export async function generateMetadata({ params }: PageProps<'/[lang]'>): Promise<Metadata> {
  const { lang } = await params
  if (!isLocale(lang)) return {}

  const { title, description } = getDictionary(lang).meta
  return { title, description }
}

/**
 * The home page, `/fr`, `/ar` and `/en`: its sections, in order. The page slides over the footer, which waits under it.
 * Each section starts with `'use client'`, so it can use state and `useI18N`. The server still writes the page as HTML.
 *
 * @param props - The page's props
 * @param props.params - The `lang` part of the address
 * @returns The page
 * @throws The missing page, if the website doesn't have this language, such as in `/de`
 */
export default async function Page({ params }: PageProps<'/[lang]'>): Promise<JSX.Element> {
  if (!isLocale((await params).lang)) notFound()

  return (
    <LookProvider>
      <main className='relative z-1 w-full bg-white'>
        <Hero />
        <BeforeAfter />
        <Try />
        <Steps />
        <YourPage />
        <Features />
        <Trades />
        <Pricing />
        <Questions />
        <Closing />
      </main>
      <Footer />
    </LookProvider>
  )
}
