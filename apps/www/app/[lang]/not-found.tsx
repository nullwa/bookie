import type { JSX } from 'react'

import { Problem } from '@/components/shared/problem'

/**
 * What shows in place of a page that doesn't exist, in the language of the address.
 * An unknown language, such as in `/de`, gets the default one. The document, the theme and the texts come from the layout.
 *
 * @returns The message
 */
export default function NotFound(): JSX.Element {
  return <Problem missing />
}
