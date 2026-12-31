import { Accordion, AccordionItem } from '@bookie/ui/accordion'
import { Badge } from '@bookie/ui/badge'
import Link from 'next/link'
import { Bento } from '@/components/home/bento'
import { Booker } from '@/components/home/booker'
import { Businesses } from '@/components/home/businesses'
import { Desk } from '@/components/home/desk'
import { Header } from '@/components/home/header'
import { Hero } from '@/components/home/hero'
import { Hub } from '@/components/home/hub'
import { Icon, type IconName } from '@/components/home/icon'
import { Action, Band, Heading } from '@/components/home/parts'
import { Process } from '@/components/home/process'
import { Story } from '@/components/home/story'
import { Ticker } from '@/components/home/ticker'
import { Wall } from '@/components/home/wall'
import { Logo } from '@/components/logo'

//#region Constants

/**
 * What every business gets.
 */
const INCLUDED: [icon: IconName, name: string][] = [
  ['calendar', 'Booking page'],
  ['check', 'Approvals'],
  ['person', 'Customer list'],
  ['mail', 'Reminders'],
  ['places', 'Rooms and tables'],
  ['pause', 'Breaks, days off'],
  ['phone', 'Phone bookings'],
  ['moon', 'Late nights'],
]

/**
 * The rules a business can set, with the limits the product has today.
 */
const RULES: [rule: string, limits: string][] = [
  ['Notice to change', '2 h to 7 days'],
  ['Booking ahead', '1 to 365 days'],
  ['Bookings each', '1 to 20'],
  ['Break after a visit', 'up to 4 h'],
  ['Night hours', '18:00 to 02:00'],
  ['Currencies', 'TND, EUR, USD'],
]

/**
 * What an owner can count on, in one figure each: where it starts to count, its value and its unit.
 */
const FIGURES: [icon: IconName, from: number, to: number, unit: string, text: string][] = [
  ['limit', 24, 0, '', 'hours booked twice, even when two people ask at once'],
  ['mail', 0, 24, ' h', 'before each visit, the customer gets a reminder'],
  ['horizon', 0, 365, '', 'days ahead your calendar can be open, if you like'],
]

/**
 * What owners ask before they start, with answers true of the product today.
 */
const QUESTIONS: { question: string; answer: string }[] = [
  { question: 'Do customers pay online?', answer: 'Not yet. They see the price when they book, and pay at your business.' },
  { question: 'Do customers need an account?', answer: 'Only to book. Anyone can look at your services and free times. One account works at every business on Bookie.' },
  { question: 'Do I have to approve every booking?', answer: 'No. Bookie can confirm them by itself. If you keep approving, a request holds its time until you answer.' },
  { question: 'What about calls and walk-ins?', answer: 'Your team books for them with a name, and a phone number if they give one.' },
  { question: 'Can one customer fill my calendar?', answer: 'A customer can have five bookings to come with you. You can change that number, or block someone.' },
  { question: 'Can I run several businesses?', answer: 'A new account has one. The enterprise plan has no limit.' },
]

/**
 * The links at the bottom, by subject.
 */
const FOOTER = [
  {
    title: 'Bookie',
    links: [
      { href: '#businesses', label: 'Businesses' },
      { href: '#how', label: 'How it works' },
      { href: '#features', label: 'Features' },
      { href: '#questions', label: 'Questions' },
    ],
  },
  {
    title: 'Account',
    links: [
      { href: '/register', label: 'Create your account' },
      { href: '/login', label: 'Sign in' },
    ],
  },
]

//#endregion

//#region Page

/**
 * The home page, for the owners of businesses that take bookings: bands between fine lines,
 * where the hours of a calendar fill in the brand colours behind small live parts of the product.
 *
 * @returns The page
 */
export default function Home() {
  return (
    <div className="overflow-x-clip bg-white text-foreground-primary">
      <Header />
      <main>
        <Hero />

        <Band className="grid grid-cols-1 lg:grid-cols-[1fr_2.1fr]">
          <div className="flex flex-col gap-8 border-separator p-5 max-lg:border-b md:p-8 lg:border-e">
            <h2 className="rise text-[24px] leading-[1.2] font-medium tracking-[-0.03em] text-balance text-foreground-muted">
              Everything a day needs, <span className="text-foreground-primary">on one desk.</span>
            </h2>
            <ul className="mt-auto grid grid-cols-2 gap-x-4 gap-y-3 text-[13px] max-[380px]:grid-cols-[auto_auto] max-[380px]:gap-x-2 sm:max-lg:grid-cols-4 lg:grid-cols-1 xl:grid-cols-2">
              {INCLUDED.map(([icon, name]) => (
                <li key={name} className="flex items-center gap-2 whitespace-nowrap">
                  <span className="size-4.5 shrink-0">
                    <Icon name={icon} />
                  </span>
                  {name}
                </li>
              ))}
            </ul>
          </div>
          <div className="min-w-0 p-2">
            <div className="relative overflow-hidden rounded-xl bg-mist p-3 md:p-8">
              <Wall shape="corners" />
              <Desk />
            </div>
          </div>
        </Band>

        <Band className="flex h-12 items-center overflow-hidden">
          <h2 className="shrink-0 border-e border-separator px-5 text-[13px] leading-8 font-medium tracking-normal md:px-8">You set the rules</h2>
          <div className="min-w-0 flex-1 overflow-hidden mask-x-from-90%">
            <ul className="drift">
              {[...RULES, ...RULES].map(([rule, limits], index) => (
                <li key={`${rule} ${index < RULES.length}`} aria-hidden={index >= RULES.length} className="flex items-center gap-2 ps-7 text-[13px] whitespace-nowrap text-foreground-muted">
                  {rule}
                  <Badge label={limits} state="brand" variant="filled" className="font-mono" />
                </li>
              ))}
            </ul>
          </div>
        </Band>

        <Band>
          <Story />
        </Band>

        <Band id="try">
          <Heading title="This is what your customers see." rest="Go on, book a haircut." />
          <div className="p-2">
            <div className="relative overflow-hidden rounded-xl bg-mist p-3 md:p-10">
              <Wall shape="corners" />
              <Booker />
            </div>
          </div>
          <p className="px-5 pt-2 pb-6 text-[14px] text-foreground-muted md:px-8">An example salon. Nothing is really booked.</p>
        </Band>

        <Band id="features">
          <Heading title="Your calendar takes care of the day." rest="You take care of the people in it.">
            <Action href="/register">Get started</Action>
          </Heading>
          <Bento />
        </Band>

        <Process />

        <Band>
          <Heading title="Online, by phone or at the door." rest="Every booking lands in one calendar.">
            <Action href="/register">Get started</Action>
          </Heading>
          <Hub />
          <dl className="grid gap-y-8 px-5 py-12 sm:grid-cols-3 sm:divide-x sm:divide-separator md:px-8 md:py-16">
            {FIGURES.map(([icon, from, to, unit, text]) => (
              <div key={text} className="rise flex flex-col sm:pe-6 sm:not-first:ps-6">
                <span className="size-5.5">
                  <Icon name={icon} />
                </span>
                <dt className="order-last mt-1.5 text-[14px] leading-[1.4] text-pretty text-foreground-muted">{text}</dt>
                <dd className="mt-4 text-[32px] leading-none font-medium tracking-[-0.04em] tabular-nums">
                  <Ticker from={from} to={to} />
                  {unit}
                </dd>
              </div>
            ))}
          </dl>
        </Band>

        <Businesses />

        <Band id="questions" className="grid items-start pb-16 md:grid-cols-[1fr_1.3fr] md:pb-24">
          <Heading title="Questions" rest="owners ask first." />
          <div className="px-5 md:pt-24 md:ps-0 md:pe-8">
            <Accordion size="md" indicator="plus" defaultValue="0">
              {QUESTIONS.map(({ question, answer }, index) => (
                <AccordionItem key={question} value={String(index)} title={question}>
                  {answer}
                </AccordionItem>
              ))}
            </Accordion>
          </div>
        </Band>

        <Band className="p-2">
          <div className="relative overflow-hidden rounded-xl bg-linear-to-br from-[#0b2545] via-[#0a4a8f] to-[#0272d5] px-5 py-16 text-white md:px-12 md:py-24">
            <Wall shape="right" ink="white" />
            <h2 className="relative max-w-140 font-display text-[clamp(2.5rem,6vw,4rem)] leading-[1.04] font-normal tracking-[-0.04em] text-balance">Your first booking could be tomorrow.</h2>
            <div className="relative mt-8 flex flex-wrap gap-2 text-foreground-primary">
              <Action href="/register" quiet>
                Create your account
              </Action>
              <Link href="/login" className="flex h-9 items-center rounded-md px-3.5 text-[14px] font-medium text-white transition-colors hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-white pointer-coarse:h-11">
                Sign in
              </Link>
            </div>
          </div>
        </Band>
      </main>

      <footer className="mx-auto flex w-[calc(100%-2rem)] max-w-272 flex-wrap gap-x-20 gap-y-10 py-12 text-[14px] md:py-16">
        <div className="me-auto">
          <Logo className="h-7 w-auto" />
          <p className="mt-3 max-w-60 text-foreground-muted">Booking software for businesses that work by the hour.</p>
        </div>
        {FOOTER.map(({ title, links }) => (
          <nav key={title} aria-label={title}>
            <p className="mb-2 text-foreground-muted">{title}</p>
            {links.map(({ href, label }) => (
              <Link key={href} href={href} className="flex h-8 items-center transition-colors pointer-coarse:h-11 hover:text-brand focus-visible:outline-2 focus-visible:outline-brand">
                {label}
              </Link>
            ))}
          </nav>
        ))}
      </footer>
    </div>
  )
}

//#endregion
