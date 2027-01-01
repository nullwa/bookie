'use client'

import { LookProvider } from '@/providers/look-provider'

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

/**
 * The sections of the home page, in order. The page slides over the footer, which waits under it.
 * Its `'use client'` covers every component it uses, so they all read the texts with `useI18N`. The server still writes the page as HTML.
 *
 * @returns The page
 */
export function Home() {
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
