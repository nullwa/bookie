import type { Metadata } from 'next'
import { Home } from '@/components/home'
import { LOCALES, toLocale } from '@/i18n'
import { getDictionary } from '@/i18n/dictionaries'

/**
 * Only the languages of the website have a home page. `app/global-not-found.tsx` answers the others, such as `/de`.
 */
export const dynamicParams = false

/**
 * Lists the home pages to write during the build, one per language.
 *
 * @returns The `lang` part of each address
 */
export function generateStaticParams() {
  return LOCALES.map((lang) => ({ lang }))
}

/**
 * Sets the title of the tab, and the text under it in search results.
 *
 * @param props - The page's props
 * @param props.params - The `lang` part of the address
 * @returns The title and the description
 */
export async function generateMetadata({ params }: PageProps<'/[lang]'>): Promise<Metadata> {
  const { title, description } = getDictionary(toLocale((await params).lang)).meta
  return { title, description }
}

/**
 * The home page, `/fr`, `/ar` and `/en`.
 *
 * @returns The page
 */
export default function HomePage() {
  return <Home />
}
