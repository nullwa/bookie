import type { Metadata } from 'next'
import { Geist, Geist_Mono } from 'next/font/google'
import './globals.css'

//#region Fonts

/**
 * The font of the text, read by Tailwind's `font-sans`.
 */
const geistSans = Geist({
  variable: '--font-geist-sans',
  subsets: ['latin'],
})

/**
 * The font of code and figures, read by Tailwind's `font-mono`.
 */
const geistMono = Geist_Mono({
  variable: '--font-geist-mono',
  subsets: ['latin'],
})

//#endregion

//#region Metadata

/**
 * The title and description of every page that doesn't set its own.
 */
export const metadata: Metadata = {
  title: 'Bookie',
  description: 'Find a business, see its free times and book one.',
}

//#endregion

//#region Layout

/**
 * The frame around every page: the document, its fonts and its global styles.
 *
 * @param props - The layout's props
 * @param props.children - The page to show
 * @returns The HTML document
 */
export default function RootLayout({ children }: LayoutProps<'/'>) {
  return (
    <html lang="en" className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}>
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  )
}

//#endregion
