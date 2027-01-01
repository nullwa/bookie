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
import { getDictionary, toLocale } from '@/i18n'
import { LookProvider } from '@/providers/look-provider'
import type { Route } from './+types/home'

/**
 * Sets the title of the tab, and the text under it in search results.
 *
 * @param args - What React Router knows of the page
 * @param args.params - The `lang` part of the address
 * @returns The tags
 */
export function meta({ params }: Route.MetaArgs) {
  const { title, description } = getDictionary(toLocale(params.lang)).meta
  return [{ title }, { name: 'description', content: description }]
}

/**
 * The home page, `/fr`, `/ar` and `/en`.
 * The page slides over the footer, which waits under it.
 *
 * @returns The sections, in order
 */
export default function Home() {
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
