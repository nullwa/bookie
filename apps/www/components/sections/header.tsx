'use client'

import type { FC } from 'react'
import { usePathname } from 'next/navigation'

import { MenuIcon } from 'lucide-react'

import { Button } from '@bookie/ui/button'
import { NavigationMenu } from '@bookie/ui/navigation-menu'
import { Popover } from '@bookie/ui/popover'

import { Logo } from '@/components/shared/logo'

import { LINKS, SECTIONS } from '@/constants/links'

import { useI18N } from '@/providers/i18n-provider'

//#region Section

/**
 * The top of every page: the logo, the links to the sections, sign in and the main action.
 * It's white over the sky of the home page, and dark on the other pages, which are white. Over the sky it takes the `dark` theme, with its greys turned white to stay readable.
 *
 * On phones the links are in a menu. `data-popover-close` closes it when one is chosen.
 *
 * @returns The header
 */
export const Header: FC = () => {
  const { t, lang } = useI18N()
  const home = usePathname() === `/${lang}`
  const links = SECTIONS.map((section) => ({ href: `/${lang}#${section}`, label: t.nav[section] }))
  const signIn = { href: LINKS.signIn, label: t.nav.signIn }

  return (
    <header className={`absolute inset-x-0 top-0 z-3 column flex items-center justify-between gap-6 py-4 ${home ? SKY : 'text-eclipse'}`}>
      <a href={`/${lang}#top`} aria-label={t.nav.home}>
        <Logo className='h-7 w-20' />
      </a>
      <div className='hidden desk:block'>
        <NavigationMenu aria-label={t.nav.label} items={links} />
      </div>
      <div className='flex items-center gap-4 font-medium'>
        <div className='hidden desk:block'>
          <NavigationMenu aria-label={signIn.label} items={[signIn]} />
        </div>
        <Button size='lg' radius='rounded' label={t.nav.start} onClick={() => location.assign(`/${lang}#pricing`)} />
        <div className='desk:hidden'>
          <Popover
            align='end'
            aria-label={t.nav.menu}
            content={
              <div data-popover-close>
                <NavigationMenu orientation='vertical' aria-label={t.nav.label} items={[...links, signIn]} />
              </div>
            }>
            <Button variant='ghost' aria-label={t.nav.menu} prefix={<MenuIcon />} />
          </Popover>
        </div>
      </div>
    </header>
  )
}

//#endregion

//#region Helpers

/**
 * The classes of the header over the sky.
 */
const SKY = 'dark text-white [--color-foreground-muted:var(--color-snow)] [--color-surface-secondary:rgb(255_255_255/0.15)]'

//#endregion
