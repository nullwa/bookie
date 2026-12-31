import { useT } from '@/providers/store/i18n'
import { LinkButton } from '../link-button'
import { LINKS } from '../links'
import { Logo } from '../logo'
import { Menu } from './menu'

/**
 * The top of the page: the logo, the links to the sections, sign in and the main action.
 * On phones the links are in a menu.
 *
 * @returns The header
 */
export function Header() {
  const t = useT()
  const links = [
    { href: '#try', label: t.nav.try },
    { href: '#page', label: t.nav.page },
    { href: '#features', label: t.nav.features },
    { href: '#pricing', label: t.nav.pricing },
    { href: '#questions', label: t.nav.questions },
  ].map(({ href, label }) => (
    <a key={href} href={href} className='py-2.5 transition-opacity hover:opacity-75'>
      {label}
    </a>
  ))

  return (
    <header className='relative z-3 column flex items-center justify-between gap-6 py-4'>
      <a href='#top' aria-label={t.nav.home}>
        <Logo className='h-7 w-20' />
      </a>
      <nav aria-label={t.nav.label} className='hidden gap-7 desk:flex'>
        {links}
      </nav>
      <div className='flex items-center gap-4 font-medium'>
        <a href={LINKS.signIn} className='hidden py-2.5 transition-opacity hover:opacity-75 desk:block'>
          {t.nav.signIn}
        </a>
        <LinkButton tone='light' size='sm' href='#pricing'>
          {t.nav.start}
        </LinkButton>
        <Menu>
          {links}
          <a href={LINKS.signIn} className='py-2.5'>
            {t.nav.signIn}
          </a>
        </Menu>
      </div>
    </header>
  )
}
