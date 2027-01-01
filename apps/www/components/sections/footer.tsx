'use client'

import type { FC, ReactNode } from 'react'

import { Logo } from '@/components/shared/logo'
import { TradeLink } from '@/components/shared/trade-link'

import { LOCALES, type Locale } from '@/i18n'
import { LINKS } from '@/constants/links'

import { useI18N } from '@/providers/i18n-provider'

//#region Section

/**
 * The end of the page, revealed from under it: the links, the languages and a giant logo.
 *
 * @returns The footer
 */
export const Footer: FC = () => {
  const { t, lang: current } = useI18N()
  const { footer: text, nav } = t
  return (
    <footer className='sticky bottom-[min(0px,100vh-1020px)] z-0 -mt-10 flex flex-[1_0_auto] flex-col overflow-hidden bg-eclipse text-snow has-focus-visible:z-2 desk:bottom-[min(0px,100vh-370px-17vw)]'>
      <div className='bleed pt-20'>
        <div className='flex flex-wrap gap-x-18 gap-y-12'>
          <div className='flex flex-[1_1_280px] flex-col items-start gap-5'>
            <a href='#top' aria-label={text.top}>
              <Logo className='h-7.5 w-21.5' />
            </a>
            <p className='max-w-75 text-lg leading-normal text-pretty text-[#9f9fa9]'>{text.text}</p>
            <a
              href='#pricing'
              className='inline-block rounded-full border text-center font-medium whitespace-nowrap transition-[scale,background-color,filter] duration-150 ease-soft select-none motion-safe:active:scale-97 border-white bg-white text-eclipse hover:brightness-93 px-6 py-3.25'>
              {t.actions.signUp}
            </a>
          </div>
          <nav aria-label={text.label} className='grid flex-[0_1_620px] grid-cols-[repeat(auto-fit,minmax(140px,1fr))] gap-x-6 gap-y-8'>
            <Column title={text.product}>
              <a href='#try'>{nav.try}</a>
              <a href='#page'>{nav.page}</a>
              <a href='#features'>{nav.features}</a>
              <a href='#pricing'>{nav.pricing}</a>
            </Column>
            <Column title={text.trades}>
              {(Object.keys(text.tradeLinks) as TradeType[]).map((trade) => (
                <TradeLink key={trade} trade={trade}>
                  {text.tradeLinks[trade]}
                </TradeLink>
              ))}
            </Column>
            <Column title={text.help}>
              <a href='#questions'>{nav.questions}</a>
              <a href={LINKS.contact}>{text.contact}</a>
              <a href={LINKS.signIn}>{nav.signIn}</a>
            </Column>
          </nav>
        </div>

        <div className='mt-8 flex flex-col items-start gap-2.5 desk:absolute desk:inset-e-[max(24px,calc(50%-576px))] desk:bottom-7 desk:mt-0 desk:items-end'>
          <div className='flex flex-wrap items-center gap-x-6 text-[#9f9fa9]'>
            <span dir='ltr'>{text.rights}</span>
            <a href={LINKS.privacy} className={LINK}>
              {text.privacy}
            </a>
            <a href={LINKS.terms} className={LINK}>
              {text.terms}
            </a>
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
                className='grid size-11 place-items-center rounded-lg aria-[current]:inset-ring-2 aria-[current]:inset-ring-snow'>
                <svg width='32' height='32' viewBox='0 0 30 30' aria-hidden='true' className='rounded-sm'>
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
 * The classes of a link of the footer.
 */
const LINK = 'inline-block py-[9px] text-[#9f9fa9] transition-colors hover:text-white'

/**
 * The props of {@link Column}.
 */
type ColumnProps = {
  /**
   * Its title.
   */
  title: string
  /**
   * Its links.
   */
  children: ReactNode
}

/**
 * A titled list of links.
 *
 * @param props - The column's props
 * @returns The column
 */
const Column: FC<ColumnProps> = ({ title, children }) => {
  return (
    <div>
      <h2 className='mb-2 text-base leading-normal tracking-normal'>{title}</h2>
      <div className='flex flex-col items-start *:inline-block *:py-2.25 *:text-[#9f9fa9] *:transition-colors *:hover:text-white'>{children}</div>
    </div>
  )
}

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
