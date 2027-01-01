'use client'

import type { FC, ReactNode } from 'react'
import { usePathname, useRouter } from 'next/navigation'

import { Button } from '@bookie/ui/button'

import { Logo } from '@/components/shared/logo'

import { LOCALES, type Locale } from '@/i18n'
import { LINKS, SECTIONS } from '@/constants/links'
import { MAIN_BUTTON } from '@/constants/styles'

import { useI18N } from '@/providers/i18n-provider'
import { useLook } from '@/providers/look-provider'

//#region Section

/**
 * The end of every page: the links, the languages and a giant logo.
 * The home page slides over it and reveals it. On the other pages it simply follows the content.
 *
 * @returns The footer
 */
export const Footer: FC = () => {
  const { t, lang: current } = useI18N()
  const { setLook } = useLook()
  const router = useRouter()
  const home = usePathname() === `/${current}`
  const { footer: text, nav } = t
  // `location` scrolls again to the section already in the address. From another page, the router keeps the chosen trade.
  const open = (href: string, trade?: TradeType) => {
    if (trade) setLook({ trade })
    if (home) location.assign(href)
    else router.push(href)
  }

  const trades = Object.keys(text.tradeLinks) as TradeType[]
  const sections = SECTIONS.map((section) => ({ label: nav[section], href: `/${current}#${section}` }))
  // A link with a trade shows "Your page" for that trade.
  const columns: { title: string; links: { label: string; href: string; trade?: TradeType }[] }[] = [
    { title: text.product, links: sections.slice(0, -1) },
    { title: text.trades, links: trades.map((trade) => ({ label: text.tradeLinks[trade], href: `/${current}#page`, trade })) },
    { title: text.help, links: [...sections.slice(-1), { label: text.contact, href: LINKS.contact }, { label: nav.signIn, href: LINKS.signIn }] },
  ]

  return (
    <footer className={`dark flex flex-[1_0_auto] flex-col overflow-hidden bg-eclipse text-snow ${home ? REVEALED : 'relative'}`}>
      <div className='bleed pt-20'>
        <div className='flex flex-wrap gap-x-18 gap-y-12'>
          <div className='flex flex-[1_1_280px] flex-col items-start gap-5'>
            <a href={`/${current}#top`} aria-label={text.top}>
              <Logo className='h-7.5 w-21.5' />
            </a>
            <p className='max-w-75 text-lg leading-normal text-pretty text-[#9f9fa9]'>{text.text}</p>
            <Button {...MAIN_BUTTON} label={t.actions.signUp} onClick={() => open(`/${current}#pricing`)} />
          </div>
          <nav aria-label={text.label} className='grid flex-[0_1_620px] grid-cols-[repeat(auto-fit,minmax(140px,1fr))] gap-x-6 gap-y-8'>
            {columns.map(({ title, links }) => (
              <div key={title}>
                <h2 className='mb-2 text-base leading-normal tracking-normal'>{title}</h2>
                <div className='-ms-2.75 flex flex-col items-start gap-2'>
                  {links.map(({ label, href, trade }) => (
                    <Button key={label} variant='link' label={label} onClick={() => open(href, trade)} />
                  ))}
                </div>
              </div>
            ))}
          </nav>
        </div>

        <div className='mt-8 flex flex-col items-start gap-2.5 desk:absolute desk:inset-e-[max(24px,calc(50%-576px))] desk:bottom-7 desk:mt-0 desk:items-end'>
          <div className='flex flex-wrap items-center text-[#9f9fa9] desk:-me-2.75'>
            <span className='me-3'>
              <bdi dir='ltr'>{text.rights}</bdi>
            </span>
            <Button variant='link' label={text.privacy} onClick={() => open(LINKS.privacy)} />
            <Button variant='link' label={text.terms} onClick={() => open(LINKS.terms)} />
          </div>
          <nav aria-label={text.language} className='flex gap-1.5'>
            {LOCALES.map((locale) => (
              // A plain link: the document changes its language, direction and fonts, so it loads again.
              <a
                key={locale}
                href={`/${locale}`}
                lang={locale}
                hrefLang={locale}
                aria-label={LANGUAGES[locale].name}
                aria-current={locale === current ? 'page' : undefined}
                className='grid size-8 place-items-center rounded-lg aria-[current]:inset-ring-2 aria-[current]:inset-ring-snow'>
                <svg width='24' height='24' viewBox='0 0 30 30' aria-hidden='true' className='rounded-sm'>
                  {LANGUAGES[locale].flag}
                </svg>
              </a>
            ))}
          </nav>
        </div>
      </div>
      <div aria-hidden='true' className='bleed mt-auto pt-12.75'>
        <Logo viewBox='0 0 69 18.2' className='h-auto w-full text-[#3a3a3d] desk:w-[62%]' />
      </div>
    </footer>
  )
}

//#endregion

//#region Helpers

/**
 * The classes that keep the footer under the home page, which slides over it.
 */
const REVEALED = 'sticky bottom-[min(0px,100vh-1020px)] z-0 -mt-10 has-focus-visible:z-2 desk:bottom-[min(0px,100vh-370px-17vw)]'

/**
 * The name of each language in that language, and the shapes of its flag, in a box of 30 by 30.
 */
const LANGUAGES: Record<Locale, { name: string; flag: ReactNode }> = {
  fr: {
    name: 'Français',
    flag: (
      <>
        <path fill='#fff' d='M0 0h30v30H0z' />
        <path fill='#0055a4' d='M0 0h10v30H0z' />
        <path fill='#ef4135' d='M20 0h10v30H20z' />
      </>
    ),
  },
  ar: {
    name: 'العربية',
    flag: (
      <>
        <path fill='#e70013' d='M0 0h30v30H0z' />
        <circle cx='15' cy='15' r='10' fill='#fff' />
        <circle cx='15' cy='15' r='7.5' fill='#e70013' />
        <circle cx='17' cy='15' r='6' fill='#fff' />
        <path fill='#e70013' d='M12.8 15L15.84 14.01L15.84 10.82L17.72 13.4L20.76 12.41L18.88 15L20.76 17.59L17.72 16.6L15.84 19.18L15.84 15.99z' />
      </>
    ),
  },
  en: {
    name: 'English',
    flag: (
      <>
        <path fill='#fff' d='M0 0h30v30H0z' />
        <path stroke='#b31942' strokeWidth='2.31' d='M0 1.15h30M0 5.77h30M0 10.38h30M0 15h30M0 19.62h30M0 24.23h30M0 28.85h30' />
        <path fill='#0a3161' d='M0 0h16v16.15H0z' />
        <path
          fill='#fff'
          d='M3 1.6l.34 1.04h1.09l-.88.64.34 1.04-.89-.64-.88.64.34-1.04-.88-.64h1.08zM8 1.6l.34 1.04h1.09l-.88.64.34 1.04-.89-.64-.88.64.34-1.04-.88-.64h1.08zM13 1.6l.34 1.04h1.09l-.88.64.34 1.04-.89-.64-.88.64.34-1.04-.88-.64h1.08zM5.5 4.9l.34 1.04h1.09l-.88.64.34 1.04-.89-.64-.88.64.34-1.04-.88-.64h1.08zM10.5 4.9l.34 1.04h1.09l-.88.64.34 1.04-.89-.64-.88.64.34-1.04-.88-.64h1.08zM3 8.2l.34 1.04h1.09l-.88.64.34 1.04-.89-.64-.88.64.34-1.04-.88-.64h1.08zM8 8.2l.34 1.04h1.09l-.88.64.34 1.04-.89-.64-.88.64.34-1.04-.88-.64h1.08zM13 8.2l.34 1.04h1.09l-.88.64.34 1.04-.89-.64-.88.64.34-1.04-.88-.64h1.08zM5.5 11.5l.34 1.04h1.09l-.88.64.34 1.04-.89-.64-.88.64.34-1.04-.88-.64h1.08zM10.5 11.5l.34 1.04h1.09l-.88.64.34 1.04-.89-.64-.88.64.34-1.04-.88-.64h1.08z'
        />
      </>
    ),
  },
}

//#endregion
