import { ThemeProvider } from '@bookie/ui/theme'
import type { Metadata } from 'next'
import { Geist, Hedvig_Letters_Serif } from 'next/font/google'
import './globals.css'

//#region Fonts

/**
 * The font of the application, read by Tailwind's `font-sans`.
 */
const geist = Geist({
  variable: '--font-geist',
  subsets: ['latin'],
})

/**
 * The font of the largest words, read by Tailwind's `font-display`.
 */
const hedvig = Hedvig_Letters_Serif({
  variable: '--font-hedvig',
  subsets: ['latin'],
  weight: '400',
})

//#endregion

//#region Metadata

/**
 * The title and description of every page that doesn't set its own.
 */
export const metadata: Metadata = {
  title: 'Bookie: booking software for salons, clinics, restaurants and courts',
  description: 'Customers see the times that are really free and book one. You approve each booking, and nobody on your team is booked twice.',
}

//#endregion

//#region Layout

/**
 * The frame around every page: the document, its fonts, its global styles, and the size and corners of its components.
 *
 * @param props - The layout's props
 * @param props.children - The page to show
 * @returns The HTML document
 */
export default function RootLayout({ children }: LayoutProps<'/'>) {
  return (
    <html lang="en" className={`${geist.variable} ${hedvig.variable} h-full antialiased`}>
      <body className="min-h-full flex flex-col">
        <ThemeProvider size="compact" radius="smooth">
          {children}
        </ThemeProvider>
      </body>
    </html>
  )
}

//#endregion
