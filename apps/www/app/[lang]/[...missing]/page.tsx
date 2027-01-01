import { notFound } from 'next/navigation'

/**
 * Catches every address that has no page, such as `/fr/nowhere`, so that `app/[lang]/not-found.tsx` answers it.
 * Without it, Next.js shows its own message. A real page always comes before it.
 *
 * @throws The missing page, always
 */
export default function MissingPage() {
  notFound()
}
