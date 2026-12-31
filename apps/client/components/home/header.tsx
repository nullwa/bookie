import Link from 'next/link'
import { Logo } from '@/components/logo'

//#region Constants

/**
 * The parts of the page worth jumping to.
 */
const LINKS = [
  { href: '#businesses', label: 'Businesses' },
  { href: '#how', label: 'How it works' },
  { href: '#features', label: 'Features' },
  { href: '#questions', label: 'Questions' },
]

//#endregion

//#region Component

/**
 * The bar at the top of the home page, which stays while the page scrolls.
 *
 * @returns The header
 */
export function Header() {
  return (
    <header className="sticky top-2 z-20 mx-auto mt-2 -mb-16 w-[calc(100%-1rem)] max-w-278 rounded-xl border border-separator bg-white/85 shadow-[0_8px_24px_-16px_rgb(0_30_80/0.2)] backdrop-blur-xl">
      <div className="flex h-12 items-center ps-3 pe-2 text-[14px] font-medium whitespace-nowrap">
        <Link href="/" aria-label="Bookie, home" className="flex h-11 items-center md:flex-1">
          <Logo className="h-6 w-auto" />
        </Link>
        <nav aria-label="Main" className="flex items-center gap-1 max-md:hidden">
          {LINKS.map(({ href, label }) => (
            <a key={href} href={href} className="flex h-11 items-center rounded-full px-3.5 transition-colors hover:text-brand focus-visible:outline-2 focus-visible:outline-brand">
              {label}
            </a>
          ))}
        </nav>
        <div className="flex items-center justify-end gap-1.5 max-md:ms-auto md:flex-1">
          <Link href="/login" className="flex h-8 items-center rounded-md px-3 pointer-coarse:h-10 transition-colors hover:bg-background-primary focus-visible:outline-2 focus-visible:outline-brand">
            Sign in
          </Link>
          <Link href="/register" className="flex h-8 items-center rounded-md bg-eclipse px-3 pointer-coarse:h-10 text-snow shadow-skeuomorphic transition-colors hover:bg-eclipse/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-eclipse">
            Get started
          </Link>
        </div>
      </div>
    </header>
  )
}

//#endregion
