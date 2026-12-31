'use client'

import { Avatar } from '@bookie/ui/avatar'
import { Badge } from '@bookie/ui/badge'
import { Button } from '@bookie/ui/button'
import { useState } from 'react'
import { Logo } from '@/components/logo'
import { Icon, type IconName } from './icon'
import { Action, Chevron, Tap } from './parts'
import { useLoop } from './use-loop'
import { Wall } from './wall'

//#region Types

/**
 * A booking of the example salon: the customer, the service, when it starts and how many hours it lasts.
 */
type Visit = [name: string, service: string, from: number, long: number]

/**
 * A day of the example salon.
 */
type Day = {
  /**
   * The day of the week.
   */
  weekday: string
  /**
   * The day of the month.
   */
  date: number
  /**
   * The bookings of each member of the team. One without a customer is a break.
   */
  team: Visit[][]
  /**
   * The request that fills the last free hour.
   */
  request: { visit: Visit; member: number }
}

/**
 * What the window of the salon shows: the team on one day, or the whole week.
 */
type View = 'Day' | 'Week'

//#endregion

//#region Constants

/**
 * The days the salon is open, in the order of the week.
 */
const WEEK = [
  { name: 'Tue', date: 16 },
  { name: 'Wed', date: 17 },
  { name: 'Thu', date: 18 },
  { name: 'Fri', date: 19 },
  { name: 'Sat', date: 20 },
]

/**
 * The team of the example salon, in the order of the columns, with the colours of their bookings.
 */
const TEAM = [
  { name: 'Dora', role: 'Hair', look: 'bg-[#e3f0fd] text-[#0a4a88]' },
  { name: 'Sami', role: 'Barber', look: 'bg-[#eff1f5] text-[#354052]' },
  { name: 'Amel', role: 'Massage', look: 'bg-[#e6f5f6] text-[#0d5560]' },
  { name: 'Ines', role: 'Nails', look: 'bg-[#ebedfc] text-[#3a4494]' },
]

/**
 * The days that go by in the window. Each has one free hour left.
 */
const DAYS: Day[] = [
  {
    weekday: 'Thursday',
    date: 18,
    team: [
      [['Leila', 'Colour', 9, 2], ['Maya', 'Haircut', 11, 1], ['', 'Break', 12, 1], ['Salma', 'Blow-dry', 14, 1], ['Rim', 'Colour', 15, 2]],
      [['Karim', 'Haircut', 9, 1], ['Youssef', 'Cut and beard', 10, 1.5], ['', 'Break', 11.5, 1], ['Selim', 'Haircut', 12.5, 1], ['Adem', 'Cut and beard', 13.5, 1.5], ['Walid', 'Haircut', 15, 1], ['Nabil', 'Haircut', 16, 1]],
      [['Wafa', 'Massage', 9, 1.5], ['Nour', 'Massage', 10.5, 1.5], ['', 'Break', 12, 1], ['Sonia', 'Hot stones', 13, 2], ['Aya', 'Massage', 15, 2]],
      [['Meriem', 'Manicure', 9, 1], ['Lina', 'Gel nails', 10, 2], ['Farah', 'Manicure', 12, 1], ['', 'Break', 13, 1], ['Yasmine', 'Gel nails', 14, 2], ['Olfa', 'Manicure', 16, 1]],
    ],
    request: { visit: ['Hana', 'Haircut', 13, 1], member: 0 },
  },
  {
    weekday: 'Friday',
    date: 19,
    team: [
      [['Ons', 'Haircut', 9, 1], ['Amira', 'Highlights', 10, 2.5], ['', 'Break', 12.5, 1], ['Syrine', 'Haircut', 13.5, 1], ['Dalia', 'Colour', 14.5, 2.5]],
      [['Hedi', 'Cut and beard', 9, 1.5], ['Anis', 'Haircut', 10.5, 1], ['Tarek', 'Haircut', 11.5, 1], ['', 'Break', 12.5, 1], ['Ziad', 'Haircut', 13.5, 1], ['Omar', 'Cut and beard', 15.5, 1.5]],
      [['Emna', 'Hot stones', 9, 2], ['Mouna', 'Massage', 11, 1], ['', 'Break', 12, 1], ['Ahlem', 'Massage', 13, 1.5], ['Hela', 'Massage', 14.5, 1.5], ['Rania', 'Massage', 16, 1]],
      [['Sarra', 'Gel nails', 9, 2], ['Ines', 'Manicure', 11, 1], ['', 'Break', 12, 1], ['Nadia', 'Gel nails', 13, 2], ['Cyrine', 'Manicure', 15, 1], ['Dorra', 'Manicure', 16, 1]],
    ],
    request: { visit: ['Skander', 'Haircut', 14.5, 1], member: 1 },
  },
]

/**
 * The pages of the application, in its menu.
 */
const MENU: [icon: IconName, name: string][] = [
  ['calendar', 'Calendar'],
  ['check', 'Requests'],
  ['person', 'Customers'],
  ['price', 'Services'],
  ['places', 'Team'],
  ['clock', 'Hours'],
]

/**
 * The first and the last hour of the calendar.
 */
const HOURS = { from: 9, to: 17 }

/**
 * The steps of one day: the bookings arrive, they rest, a request comes in, it is approved, and the full day rests.
 */
const STEPS = 5

//#endregion

//#region Component

/**
 * The first screen: the slogan over the calendar of a salon that fills up, one last request at a time.
 *
 * @returns The first screen
 */
export function Hero() {
  const [playing, setPlaying] = useState(true)
  const [view, setView] = useState<View>('Day')
  const [ref, step, setStep] = useLoop<HTMLDivElement>(DAYS.length * STEPS, 1900, playing)
  const at = Math.floor(step / STEPS)
  const phase = step % STEPS

  const day = DAYS[at]
  const count = booked(day) + (phase > 2 ? 1 : 0)

  return (
    <section className="relative isolate overflow-x-clip border-b border-separator">
      <div className="absolute inset-0 -z-1">
        <Wall shape="hero" signal={Math.floor((step + STEPS - 2) / STEPS)} />
      </div>
      <div className="mx-auto w-[calc(100%-2rem)] max-w-272 lg:h-208">
        <div className="pt-30 pb-12 lg:absolute lg:w-116 lg:pt-38">
          <a href="#how" className="enter inline-flex h-9 items-center gap-2.5 rounded-md border border-border bg-white ps-3 pe-1.5 text-[14px] transition-colors [--turn:0] hover:bg-background-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand">
            Bookings today
            <span className="inline-flex h-6 items-center gap-1 overflow-hidden rounded-sm bg-brand-alt ps-2 pe-1.5 font-mono text-[13px] text-brand-alt-foreground tabular-nums">
              <span key={count} className="roll">
                {count}
              </span>
              <Chevron className="size-3" />
            </span>
          </a>
          <h1 className="mt-6 font-display text-[clamp(3rem,7.4vw,4.5rem)] leading-[1.02] font-normal tracking-[-0.045em]">
            <span className="line [--turn:1]">
              <span>Fully booked.</span>
            </span>{' '}
            <span className="line [--turn:2]">
              <span>Perfectly calm.</span>
            </span>
          </h1>
          <p className="enter mt-5 max-w-95 text-[17px] leading-[1.5] text-pretty text-foreground-muted [--turn:6]">
            Booking software for <Strong>salons</Strong>, <Strong>clinics</Strong>, <Strong>restaurants</Strong> and <Strong>courts</Strong>. Customers take your free hours. You just say yes.
          </p>
          <div className="enter mt-7 flex flex-wrap gap-2 [--turn:8]">
            <Action href="/register">Create your account</Action>
            <Action href="#try" quiet>
              Try a booking
            </Action>
          </div>
        </div>
        <Customer day={day} phase={phase} />
        <div className="enter relative [--turn:9] lg:absolute lg:top-94 lg:bottom-0 lg:left-[calc(50%-5.5rem)] lg:w-[min(66rem,calc(50vw+4rem))]">
          <div aria-hidden="true" className="absolute -inset-3 -z-1 rounded-[2rem] bg-linear-to-br from-[#5b5cf0]/25 via-brand/25 to-[#1fb0ee]/30 mask-b-from-60% blur-xl" />
          <div ref={ref} className="h-140 overflow-hidden rounded-t-2xl mask-b-from-65% lg:h-full">
            <Window
              day={day}
              phase={phase}
              view={view}
              onView={(next) => {
                setView(next)
                setPlaying(next === 'Day')
              }}
              playing={playing}
              onPlay={() => setPlaying(!playing)}
              onTurn={() => setStep(((at + 1) % DAYS.length) * STEPS)}
            />
          </div>
          <Sent name={day.request.visit[0]} shown={phase === 4 && view === 'Day'} />
          <Request
            day={day}
            phase={view === 'Day' ? phase : 0}
            onApprove={() => {
              setPlaying(false)
              setStep(at * STEPS + 3)
            }}
          />
        </div>
      </div>
    </section>
  )
}

//#endregion

//#region Helpers

/**
 * Writes an hour the way the calendar does.
 *
 * @param hour - The hour, where a half is thirty minutes
 * @returns The hour and the minutes
 * @example
 * clock(13.5) // '13:30'
 */
function clock(hour: number): string {
  return `${Math.floor(hour)}:${hour % 1 ? '30' : '00'}`
}

/**
 * Counts the bookings of a day, without its breaks and its request.
 *
 * @param day - The day
 * @returns How many there are
 */
function booked(day: Day): number {
  return day.team.flat().filter(([name]) => name).length
}

/**
 * A word that stands out in a grey sentence.
 *
 * @param props - The component's props
 * @param props.children - The word
 * @returns The word
 */
function Strong({ children }: { children: string }) {
  return <strong className="font-medium text-foreground-primary">{children}</strong>
}

/**
 * The calendar of the salon: its team side by side, and the hours of one day.
 *
 * @param props - The component's props
 * @param props.day - The day on show
 * @param props.phase - The step of the day
 * @param props.view - What it shows
 * @param props.onView - Called with the view the visitor chooses
 * @param props.playing - `true` while the days go by, `false` when they are paused
 * @param props.onPlay - Called to pause or to play
 * @param props.onTurn - Called to go to the next day
 * @returns The window
 */
function Window({ day, phase, view, onView, playing, onPlay, onTurn }: { day: Day; phase: number; view: View; onView: (view: View) => void; playing: boolean; onPlay: () => void; onTurn: () => void }) {
  const full = phase > 2
  const hours = Array.from({ length: HOURS.to - HOURS.from }, (_, index) => HOURS.from + index)

  return (
    <div className="grid h-full overflow-hidden rounded-t-2xl border border-b-0 border-brand/20 bg-white text-start 2xl:grid-cols-[11rem_1fr]">
      <aside aria-hidden="true" className="border-e border-separator p-3 text-[13px] max-2xl:hidden">
        <Logo className="ms-2 mt-1 h-5 w-auto" />
        <ul className="mt-5 flex flex-col gap-px text-foreground-muted">
          {MENU.map(([icon, name], index) => (
            <li key={name} className={`flex h-8 items-center gap-2 rounded-md px-2 ${index ? '' : 'bg-brand-alt font-medium text-brand-alt-foreground'}`}>
              <span className="size-4">
                <Icon name={icon} />
              </span>
              {name}
              {name === 'Requests' && <Badge count={1} state="brand" radius="rounded" className={`ms-auto transition-[opacity,scale] duration-500 ease-spring ${phase === 2 ? '' : 'scale-50 opacity-0'}`} />}
            </li>
          ))}
        </ul>
      </aside>

      <div className="min-w-0">
        <div className="flex h-13 items-center gap-0.5 px-4">
          <p className="me-auto text-[15px] font-medium tracking-[-0.01em] whitespace-nowrap">
            {view === 'Week' ? (
              <>
                16 to 20 <span className="text-foreground-muted">March</span>
              </>
            ) : (
              <>
                {day.weekday}{' '}
                <span className="text-foreground-muted">
                  {day.date}
                  <span className="max-sm:hidden"> March</span>
                </span>
              </>
            )}
          </p>
          {view === 'Day' && <Badge key={String(full)} label={full ? 'Fully booked' : '1 hour free'} state={full ? 'brand' : 'neutral'} variant={full ? 'solid' : 'outline'} className="pop me-1.5 shrink-0" />}
          <fieldset aria-label="View" className="relative me-1 grid grid-cols-2 rounded-md bg-background-primary p-0.5 text-[13px] max-sm:hidden">
            <span aria-hidden="true" className={`absolute inset-y-0.5 left-0.5 w-[calc(50%-0.125rem)] rounded-sm bg-white shadow-sm transition-[translate] duration-400 ease-spring ${view === 'Week' ? 'translate-x-full' : ''}`} />
            {(['Day', 'Week'] as const).map((name) => (
              <button key={name} type="button" aria-pressed={view === name} onClick={() => onView(name)} className={`relative h-6.5 cursor-pointer rounded-sm px-2.5 transition-colors focus-visible:outline-2 focus-visible:outline-brand ${view === name ? 'font-medium' : 'text-foreground-muted hover:text-foreground-primary'}`}>
                {name}
              </button>
            ))}
          </fieldset>
          {view === 'Day' && (
            <>
              <Button aria-label={playing ? 'Pause' : 'Play'} state="neutral" variant="ghost" onClick={onPlay} className="motion-reduce:hidden" prefix={<PlayIcon playing={playing} />} />
              <Button aria-label="Next day" state="neutral" variant="ghost" onClick={onTurn} prefix={<Chevron className="" />} />
            </>
          )}
        </div>

        <div aria-hidden="true" className="pe-3 pb-3 [--hour:3.1rem] md:pe-4">
          {view === 'Week' ? (
            <WeekView />
          ) : (
            <>
              <div className="grid grid-cols-[3.25rem_repeat(2,1fr)] gap-x-1.5 border-y border-separator py-1.5 text-[13px] sm:grid-cols-[3.25rem_repeat(4,1fr)] md:grid-cols-[4rem_repeat(4,1fr)] md:gap-x-2">
                <span />
                {TEAM.map(({ name, role, look }, index) => (
                  <span key={name} className={`flex items-center gap-2 font-medium ${index > 1 ? 'max-sm:hidden' : ''}`}>
                    <Avatar alt="" fallback={name[0]} className={look} />
                    {name} <span className="font-normal text-foreground-muted max-xl:hidden">{role}</span>
                  </span>
                ))}
              </div>
              <div className="relative grid h-[calc(8*var(--hour))] grid-cols-[3.25rem_repeat(2,1fr)] gap-x-1.5 sm:grid-cols-[3.25rem_repeat(4,1fr)] md:grid-cols-[4rem_repeat(4,1fr)] md:gap-x-2">
                {hours.map((hour, index) => (
                  <span key={hour} style={{ top: `calc(${index} * var(--hour))` }} className={`absolute inset-x-0 flex text-[12px] text-foreground-muted tabular-nums ${index ? 'border-t border-separator' : ''}`}>
                    <span className="w-13 pt-1.5 pe-3 text-end md:w-16">{hour !== 11 && clock(hour)}</span>
                  </span>
                ))}
                <span className="now absolute right-0 left-1 flex h-4.5 -translate-y-1/2 items-center after:h-px after:flex-1 after:bg-error" style={{ top: 'calc(2.35 * var(--hour))' }}>
                  <span className="rounded-full bg-error px-1.5 text-[11px] leading-4.5 font-medium text-white tabular-nums">11:21</span>
                </span>
                <span />
                {day.team.map((visits, member) => (
                  <div key={`${TEAM[member].name} ${day.date}`} className={`relative ${member > 1 ? 'max-sm:hidden' : ''}`}>
                    {visits.map((visit, index) => (
                      <Slot key={visit[2]} visit={visit} look={visit[0] ? TEAM[member].look : 'text-foreground-muted'} delay={member * 90 + index * 70 + 250} />
                    ))}
                    {day.request.member === member && phase > 1 && <Slot key={full ? 'booked' : 'asked'} visit={day.request.visit} look={full ? 'bg-brand text-white shadow-[0_12px_24px_-10px_rgb(2_114_213/0.7)]' : 'wait bg-white text-brand ring-[1.5px] ring-brand ring-inset'} delay={0} />}
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  )
}

/**
 * One booking in the calendar, or a break.
 *
 * @param props - The component's props
 * @param props.visit - The booking
 * @param props.look - Its colours
 * @param props.delay - How long it waits before it appears, in milliseconds
 * @returns The block, at its hour
 */
function Slot({ visit: [name, service, from, long], look, delay }: { visit: Visit; look: string; delay: number }) {
  return (
    <div style={{ top: `calc(${from - HOURS.from} * var(--hour) + 2px)`, height: `calc(${long} * var(--hour) - 4px)` }} className="absolute inset-x-0">
      <div style={{ animationDelay: `${delay}ms` }} className="slot h-full">
        <div className={`flex h-full flex-col overflow-hidden rounded-md px-2 py-1 text-[12px] leading-[1.35] transition-colors duration-500 ${look}`}>
          <span className="flex justify-between gap-2 font-medium">
            <span className="truncate">{name || service}</span>
            {name && <span className="font-normal tabular-nums opacity-60 max-xl:hidden">{clock(from)}</span>}
          </span>
          {name && <span className="truncate opacity-75">{service}</span>}
        </div>
      </div>
    </div>
  )
}

/**
 * The request for the last free hour, which floats over the window and can be approved.
 *
 * @param props - The component's props
 * @param props.day - The day on show
 * @param props.phase - The step of the day
 * @param props.onApprove - Called when the visitor approves
 * @returns The request, hidden until it comes in
 */
function Request({ day, phase, onApprove }: { day: Day; phase: number; onApprove: () => void }) {
  const [name, service, from] = day.request.visit
  const approved = phase > 2

  return (
    <div className={`absolute inset-x-4 bottom-8 mx-auto max-w-76 rounded-xl border border-separator bg-white p-3 text-[13px] shadow-[0_32px_64px_-20px_rgb(0_30_80/0.45)] transition-[opacity,translate,scale,visibility] duration-700 ease-spring lg:right-8 lg:bottom-10 lg:left-auto lg:w-76 ${phase === 2 || phase === 3 ? '' : 'invisible translate-y-4 scale-95 opacity-0'}`}>
      <div className="flex items-center gap-2.5">
        <Avatar alt="" fallback={name[0]} className="bg-brand-alt text-brand-alt-foreground" />
        <p className="me-auto leading-snug">
          <span className="block font-medium whitespace-nowrap">
            {name}, {service.toLowerCase()}
          </span>
          <span className="whitespace-nowrap text-foreground-muted">
            {day.weekday.slice(0, 3)} {clock(from)}, {TEAM[day.request.member].name}
          </span>
        </p>
        <span className="relative">
          <Button label={approved ? 'Booked' : 'Approve'} state={approved ? 'brand' : 'default'} disabled={approved} onClick={onApprove} className="min-w-18 disabled:opacity-100 pointer-coarse:h-10" />
          {approved && (
            <span className="text-brand">
              <Tap />
            </span>
          )}
        </span>
      </div>
    </div>
  )
}

/**
 * The email that follows an approval, as a small note over the window.
 *
 * @param props - The component's props
 * @param props.name - Who gets it
 * @param props.shown - `true` while the note is up, `false` when it is away
 * @returns The note
 */
function Sent({ name, shown }: { name: string; shown: boolean }) {
  return (
    <div aria-hidden="true" className={`absolute inset-x-0 bottom-10 mx-auto flex h-10 w-fit items-center gap-2 rounded-full border border-separator bg-white ps-3 pe-4 text-[13px] font-medium shadow-[0_24px_48px_-16px_rgb(0_30_80/0.4)] transition-[opacity,translate,scale] duration-700 ease-spring lg:right-8 lg:left-auto lg:mx-0 ${shown ? '' : 'translate-y-4 scale-90 opacity-0'}`}>
      <span className="size-4.5">
        <Icon name="mail" />
      </span>
      Email sent to {name}
    </div>
  )
}

/**
 * The same booking from the side of the customer: a small booking page, where they take the last free time.
 * It has its place on wide screens only.
 *
 * @param props - The component's props
 * @param props.day - The day they look at
 * @param props.phase - Where the scene is
 * @returns The card, as decoration
 */
function Customer({ day, phase }: { day: Day; phase: number }) {
  const [, service, from] = day.request.visit
  const chosen = phase > 0
  const status = ['Pick a time', 'Send request', 'Waiting for the salon', 'You’re booked', 'You’re booked'][phase]

  return (
    <div aria-hidden="true" className="enter absolute bottom-9 z-1 w-68 rounded-xl border border-separator bg-white/95 p-3 text-[13px] shadow-[0_24px_48px_-20px_rgb(0_30_80/0.35)] [--turn:12] max-lg:hidden">
      <div className="flex items-center justify-between">
        <span className="font-medium">{service}</span>
        <span className="text-foreground-muted tabular-nums">45 min, 35 TND</span>
      </div>
      <div className="mt-2.5 grid grid-cols-5 gap-1">
        {WEEK.map(({ name, date }) => (
          <span key={date} className={`grid h-10 place-content-center rounded-md text-center text-[11px] leading-[1.25] transition-colors duration-500 ${date === day.date ? 'bg-eclipse text-white' : 'text-foreground-muted'}`}>
            {name}
            <span className="font-medium tabular-nums">{date}</span>
          </span>
        ))}
      </div>
      <div key={day.date} className="mt-1.5 grid grid-cols-4 gap-1 tabular-nums">
        {[from - 3, from - 1.5, from, from + 1].map((time, index) => (
          <span key={time} style={{ animationDelay: `${index * 60}ms` }} className={`roll relative grid h-7.5 place-items-center rounded-md border transition-colors duration-300 ${time !== from ? 'border-transparent bg-background-primary text-foreground-muted/60 line-through' : chosen ? 'border-brand bg-brand font-medium text-white' : 'border-brand font-medium text-brand'}`}>
            {clock(time)}
            {time === from && phase === 1 && <Tap />}
          </span>
        ))}
      </div>
      <div className={`relative mt-2 flex h-8 items-center justify-center gap-1.5 overflow-hidden rounded-md font-medium transition-colors duration-500 ${['bg-background-primary text-foreground-muted', 'bg-eclipse text-white', 'bg-warning-alt text-warning-alt-foreground', 'bg-success-alt text-success-alt-foreground', 'bg-success-alt text-success-alt-foreground'][phase]}`}>
        <span key={status} className="roll">
          {status}
        </span>
      </div>
    </div>
  )
}

/**
 * The week of the salon: a column for each day, with a narrow lane for each member of the team.
 *
 * @returns The week, in place of the day
 */
function WeekView() {
  return (
    <>
      <div className="grid grid-cols-[3.25rem_repeat(5,1fr)] gap-x-2 border-y border-separator py-1.5 text-[13px] md:grid-cols-[4rem_repeat(5,1fr)]">
        <span />
        {WEEK.map(({ name, date }) => (
          <span key={date} className="flex h-6 items-center gap-1.5 font-medium">
            {name} <span className="font-normal text-foreground-muted tabular-nums">{date}</span>
          </span>
        ))}
      </div>
      <div className="relative grid h-[calc(8*var(--hour))] grid-cols-[3.25rem_repeat(5,1fr)] gap-x-2 md:grid-cols-[4rem_repeat(5,1fr)]">
        {Array.from({ length: HOURS.to - HOURS.from }, (_, index) => (
          <span key={index} style={{ top: `calc(${index} * var(--hour))` }} className={`absolute inset-x-0 text-[12px] text-foreground-muted tabular-nums ${index ? 'border-t border-separator' : ''}`}>
            <span className="block w-13 pt-1.5 pe-3 text-end md:w-16">{clock(HOURS.from + index)}</span>
          </span>
        ))}
        <span />
        {WEEK.map(({ date }, column) => (
          <div key={date} className="grid grid-cols-4 gap-0.5">
            {TEAM.map(({ name, look }, lane) => (
              <div key={name} className="relative">
                {DAYS[(column + 1) % 2].team[(lane + (column > 2 ? 2 : 0) + (column % 2 ? 0 : column)) % 4].map(
                  ([customer, , from, long], index) =>
                    customer && (
                      <span key={from} style={{ top: `calc(${from - HOURS.from} * var(--hour) + 1px)`, height: `calc(${long} * var(--hour) - 2px)`, animationDelay: `${column * 60 + lane * 25 + index * 35}ms` }} className={`slot absolute inset-x-0 rounded-sm ${look}`} />
                    ),
                )}
              </div>
            ))}
          </div>
        ))}
      </div>
    </>
  )
}

/**
 * Two bars or a triangle.
 *
 * @param props - The component's props
 * @param props.playing - `true` for the bars that pause, `false` for the triangle that plays
 * @returns The icon
 */
function PlayIcon({ playing }: { playing: boolean }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d={playing ? 'M7 6h3v12H7zM14 6h3v12h-3z' : 'M8 5.5v13l10.5-6.5z'} />
    </svg>
  )
}

//#endregion
