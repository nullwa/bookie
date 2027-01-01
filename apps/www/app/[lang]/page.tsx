import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { Home } from '@/components/home'
import { isLocale } from '@/i18n'
import { getDictionary } from '@/i18n/dictionaries'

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
 * The home page, `/fr`, `/ar` and `/en`.
 *
 * @param props - The page's props
 * @param props.params - The `lang` part of the address
 * @returns The page
 * @throws The missing page, if the website doesn't have this language, such as in `/de`
 */
export default async function HomePage({ params }: PageProps<'/[lang]'>) {
  if (!isLocale((await params).lang)) notFound()

  return <Home />
}
