import geist from '@fontsource-variable/geist/files/geist-latin-wght-normal.woff2?url'
import type { ReactNode } from 'react'
import { isRouteErrorResponse, Links, Meta, Outlet, Scripts, useParams } from 'react-router'
import { Problem } from '@/components/problem'
import { toLocale } from '@/i18n'
import type { Route } from './+types/root'
import './globals.css'

//#region Document

/**
 * Lists the files of the `<head>`: the icon, and the main font, loaded early because every page shows it at once.
 *
 * @returns The links
 */
export const links: Route.LinksFunction = () => [
  { rel: 'icon', href: '/icon.svg', type: 'image/svg+xml' },
  { rel: 'preload', href: geist, as: 'font', type: 'font/woff2', crossOrigin: 'anonymous' },
]

/**
 * The document around every page, in its language and direction. It's around the errors too.
 * It has no `ScrollRestoration`: that one sends links such as `#page` back to the top, and the browser handles them well.
 *
 * @param props - The document's props
 * @param props.children - The page
 * @returns The HTML document
 */
export function Layout({ children }: { children: ReactNode }) {
  const lang = toLocale(useParams().lang)

  return (
    <html lang={lang} dir={lang === 'ar' ? 'rtl' : 'ltr'} className='antialiased'>
      <head>
        <meta charSet='utf-8' />
        <meta name='viewport' content='width=device-width, initial-scale=1' />
        <Meta />
        <Links />
      </head>
      <body className='flex min-h-screen flex-col overflow-x-clip'>
        {children}
        <Scripts />
      </body>
    </html>
  )
}

//#endregion

//#region Page

/**
 * The page of the address.
 *
 * @returns The page
 */
export default function App() {
  return <Outlet />
}

/**
 * What shows in place of a page that doesn't exist or that failed.
 *
 * @param props - The boundary's props
 * @param props.error - What went wrong
 * @returns The message
 */
export function ErrorBoundary({ error }: Route.ErrorBoundaryProps) {
  return <Problem missing={isRouteErrorResponse(error) && error.status === 404} />
}

//#endregion
