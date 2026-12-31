'use client'

import { Avatar } from '@bookie/ui/avatar'
import { Badge } from '@bookie/ui/badge'
import type { ReactNode } from 'react'
import { Glow } from './glow'
import { Icon } from './icon'
import { Tap } from './parts'
import { useLoop } from './use-loop'
import { Wall } from './wall'

//#region Constants

/**
 * The requests that come in while the business is closed.
 */
const NIGHT = [
  { at: '21:48', text: 'Hana, Thu at 14:00' },
  { at: '23:12', text: 'Omar, Fri at 11:00' },
  { at: '06:40', text: 'Leila, Sat at 10:00' },
]

/**
 * The emails of a booking, in the order they are sent.
 */
const EMAILS = ['Request received', 'You’re booked', 'See you tomorrow']

/**
 * What each role in a business can do.
 */
const ROLES = [
  { role: 'Owner', text: 'Runs the business' },
  { role: 'Manager', text: 'Runs the calendar' },
  { role: 'Staff', text: 'Sees and blocks own hours' },
]

/**
 * The week of the example salon. Hours are counted from nine, out of eleven.
 */
const WEEK: { day: string; open: [from: number, long: number][] }[] = [
  { day: 'Tue', open: [[0, 9]] },
  { day: 'Wed', open: [[0, 9]] },
  { day: 'Thu', open: [[0, 11]] },
  { day: 'Fri', open: [[0, 3], [5, 6]] },
  { day: 'Sat', open: [[1, 6]] },
]

//#endregion

//#region Component

/**
 * What the product does, as six small scenes on quiet cards.
 *
 * @returns The cards, as a list
 */
export function Bento() {
  return (
    <Glow className="grid gap-2 p-2 md:grid-cols-6">
      <Card title="Open while you sleep" text="Your page takes requests at midnight and on your day off." className="md:col-span-6 lg:col-span-4">
        <Night />
      </Card>
      <Card title="Everyone is told" text="Emails go out by themselves, up to the day before." className="md:col-span-3 lg:col-span-2">
        <Emails />
      </Card>
      <Card title="Each to their own" text="Owners, managers and staff see what they need." className="md:col-span-3 lg:col-span-2">
        <Roles />
      </Card>
      <Card title="One hour, one customer" text="Two can ask in the same second. One gets it." className="md:col-span-3 lg:col-span-2">
        <Race />
      </Card>
      <Card title="Your team on one page" text="Everybody works in the same calendar." className="md:col-span-3 lg:col-span-2">
        <Together />
      </Card>
      <Card title="Plans change. You stay in charge" text="Close an afternoon and see which bookings it touches. Nothing is cancelled for you." className="md:col-span-6 md:h-100">
        <Week />
      </Card>
    </Glow>
  )
}

//#endregion

//#region Helpers

/**
 * One feature: a scene, over its name and a sentence.
 *
 * @param props - The component's props
 * @param props.title - Its name
 * @param props.text - The sentence
 * @param props.className - Its place in the grid
 * @param props.children - The scene
 * @returns The card, as an item of a list
 */
function Card({ title, text, className, children }: { title: string; text: string; className: string; children: ReactNode }) {
  return (
    <li className={`rise relative flex h-84 min-w-0 flex-col rounded-xl border border-separator bg-white p-1.5 transition-[border-color,box-shadow] duration-300 hover:shadow-[0_24px_48px_-28px_rgb(2_114_213/0.45)] ${className}`}>
      <div aria-hidden="true" className="relative grid min-h-0 flex-1 grid-cols-1 place-items-center overflow-hidden rounded-lg border border-separator bg-mist">
        {children}
      </div>
      <div className="px-3 pt-3.5 pb-3">
        <h3 className="text-[15px] leading-snug font-medium tracking-[-0.01em]">{title}</h3>
        <p className="mt-0.5 text-[14px] leading-snug text-pretty text-foreground-muted">{text}</p>
      </div>
    </li>
  )
}

/**
 * Requests that arrive at night, one after another.
 *
 * @returns The scene
 */
function Night() {
  const [ref, step] = useLoop<HTMLDivElement>(NIGHT.length, 2600)
  const { at, text } = NIGHT[step]

  return (
    <>
      <Wall shape="corners" signal={step} />
      <div ref={ref} className="relative flex h-11 w-[calc(100%-2.5rem)] max-w-84 items-center gap-3 rounded-xl border border-separator bg-white ps-3 pe-2 text-[14px] shadow-[0_16px_32px_-16px_rgb(0_30_80/0.25)]">
        <span className="size-5 shrink-0">
          <Icon name="moon" />
        </span>
        <span key={at} className="enter flex min-w-0 flex-1 items-center gap-3 [--turn:0]">
          <span className="min-w-0 flex-1 truncate">{text}</span>
          <Badge label={at} state="brand" variant="filled" className="font-mono tabular-nums" />
        </span>
      </div>
    </>
  )
}

/**
 * The emails of a booking, which arrive one under another.
 *
 * @returns The scene
 */
function Emails() {
  const [ref, step] = useLoop<HTMLDivElement>(5, 1400)

  return (
    <>
      <Wall shape="corners" signal={step} />
      <div ref={ref} className="relative flex w-full flex-col gap-2.5 px-5">
        {EMAILS.map((title, index) => (
          <div key={title} style={{ marginInlineStart: `${index * 9}%` }} className={`flex h-10 w-[82%] items-center gap-2.5 rounded-xl border border-separator bg-white px-3 text-[13px] font-medium shadow-[0_12px_24px_-16px_rgb(0_30_80/0.3)] transition-[opacity,translate] duration-700 ease-[cubic-bezier(0.16,1,0.3,1)] ${step > index ? '' : 'translate-y-4 opacity-0'}`}>
            <span className="size-5 shrink-0">
              <Icon name="mail" />
            </span>
            <span className="truncate">{title}</span>
          </div>
        ))}
      </div>
    </>
  )
}

/**
 * The three roles, each in turn in the light.
 *
 * @returns The scene
 */
function Roles() {
  const [ref, step] = useLoop<HTMLDivElement>(ROLES.length, 1800)

  return (
    <div ref={ref} className="flex w-full flex-col gap-2 ps-8">
      {ROLES.map(({ role, text }, index) => (
        <div key={role} className={`-me-4 flex h-13 items-center gap-2.5 rounded-s-xl border border-e-0 bg-white px-3 text-[13px] transition-[border-color,translate,box-shadow] duration-600 ease-[cubic-bezier(0.16,1,0.3,1)] ${step === index ? '-translate-x-3 border-brand shadow-[0_12px_28px_-14px_rgb(2_114_213/0.45)]' : 'border-separator'}`}>
          <Avatar alt="" fallback={role[0]} className={`transition-colors duration-500 ${step === index ? 'bg-brand text-white' : ''}`} />
          <span className="min-w-0 leading-snug">
            <span className="block font-medium">{role}</span>
            <span className="block truncate text-foreground-muted">{text}</span>
          </span>
        </div>
      ))}
    </div>
  )
}

/**
 * Two people who reach for one hour. The hour goes to the first, and the other sees the next one.
 *
 * @returns The scene
 */
function Race() {
  const [ref, step] = useLoop<HTMLDivElement>(4, 1500)
  const tile = 'grid size-12 place-items-center rounded-xl border text-[16px] font-medium shadow-[0_12px_24px_-14px_rgb(0_30_80/0.3)] transition-[background-color,border-color,color,translate] duration-700 ease-[cubic-bezier(0.16,1,0.3,1)]'
  const won = step > 1

  return (
    <div ref={ref} className="relative flex items-center">
      <span className={`${tile} bg-white ${won ? 'border-brand text-brand' : 'border-separator'} ${step ? 'translate-x-0' : '-translate-x-4'}`}>L</span>
      <span className={`${tile} relative mx-3 w-20! font-mono tabular-nums ${won ? 'border-brand bg-brand text-white' : 'border-separator bg-white'}`}>
        14:00
        {step === 2 && <Tap />}
      </span>
      <span className={`${tile} border-separator bg-white ${step ? 'translate-x-0' : 'translate-x-4'} ${won ? 'text-foreground-muted' : ''}`}>O</span>
      <Badge label="14:45 is free" state="neutral" variant="outline" className={`absolute top-full right-0 mt-3 transition-[opacity,translate] duration-600 ${step > 2 ? '' : '-translate-y-2 opacity-0'}`} />
    </div>
  )
}

/**
 * A calendar with the pointers of two people moving in it.
 *
 * @returns The scene
 */
function Together() {
  const [ref, step] = useLoop<HTMLDivElement>(4, 1600)
  const people = [
    { name: 'Dora', look: 'bg-brand text-white', ink: 'text-brand', place: ['left-[12%] top-[70%]', 'left-[40%] top-[34%]', 'left-[40%] top-[34%]', 'left-[18%] top-[52%]'] },
    { name: 'Sami', look: 'bg-eclipse text-white', ink: 'text-eclipse', place: ['left-[66%] top-[22%]', 'left-[60%] top-[30%]', 'left-[68%] top-[64%]', 'left-[68%] top-[64%]'] },
  ]
  const blocks = [[2, 3, 2], [3, 1, 3], [1, 3, 2], [2, 2, 3]]

  return (
    <div ref={ref} className="absolute inset-x-0 top-9 bottom-0">
      <div className="ms-8 grid h-full grid-cols-4 gap-1.5 rounded-ss-xl border-s border-t border-separator bg-white p-3 shadow-[0_16px_32px_-20px_rgb(0_30_80/0.3)]">
        {blocks.map((column, index) => (
          <div key={column.join('')} className="flex flex-col gap-1.5">
            <span className="mb-1.5 h-2 w-3/5 rounded-full bg-separator" />
            {column.map((long, row) => (
              <span key={`${long} ${row}`} style={{ flexGrow: long }} className={`rounded-md transition-colors duration-700 ${(index === 1 && row === 0 && step > 0 && step < 3) || (index === 2 && row === 2 && step > 1) ? 'bg-brand' : (index + row) % 2 ? 'bg-brand-alt' : 'bg-background-primary'}`} />
            ))}
          </div>
        ))}
      </div>
      {people.map(({ name, look, ink, place }) => (
        <span key={name} className={`absolute flex items-start transition-[left,top] duration-1000 ease-[cubic-bezier(0.6,0,0.1,1)] ${ink} ${place[step]}`}>
          <svg viewBox="0 0 16 16" className="size-5 drop-shadow">
            <path d="M2 1.5 13.5 7 8.3 8.5 6 13.5z" fill="currentColor" stroke="white" strokeWidth="1.2" strokeLinejoin="round" />
          </svg>
          <span className={`mt-3.5 rounded-md px-2 py-0.5 text-[12px] font-medium ${look}`}>{name}</span>
        </span>
      ))}
    </div>
  )
}

/**
 * The opening hours of a week. Friday afternoon closes, and the bookings it touches come up.
 *
 * @returns The scene
 */
function Week() {
  const [ref, step] = useLoop<HTMLDivElement>(5, 1700)
  const closed = step > 0

  return (
    <>
      <Wall shape="corners" signal={Number(closed)} />
      <div ref={ref} className="absolute inset-x-5 top-10 bottom-0 mx-auto flex max-w-150 flex-col justify-center gap-3 rounded-t-xl border border-b-0 border-separator bg-white px-5 text-[14px] shadow-[0_24px_48px_-24px_rgb(0_30_80/0.3)] md:px-8">
        {WEEK.map(({ day, open }) => (
          <div key={day} className="flex items-center gap-4">
            <span className={`w-8 transition-colors duration-500 ${day === 'Fri' && closed ? 'font-medium' : 'text-foreground-muted'}`}>{day}</span>
            <span className="hatch relative h-5.5 flex-1 overflow-hidden rounded-md">
              {open.map(([from, long]) => (
                <span key={from} style={{ left: `${(from / 11) * 100}%`, width: `${(long / 11) * 100}%` }} className={`absolute inset-y-0 origin-left rounded-md bg-brand-alt transition-transform duration-900 ease-[cubic-bezier(0.65,0,0.35,1)] ${closed && day === 'Fri' && from ? 'scale-x-0' : ''}`} />
              ))}
            </span>
          </div>
        ))}
      </div>
      <div className={`absolute right-4 bottom-4 flex items-center gap-3 rounded-xl border border-separator bg-white p-2.5 pe-4 text-[13px] shadow-[0_24px_48px_-16px_rgb(0_30_80/0.35)] transition-[opacity,translate] duration-700 ease-[cubic-bezier(0.16,1,0.3,1)] md:right-[14%] md:bottom-12 ${step > 1 ? '' : 'translate-y-5 opacity-0'}`}>
        <span className="flex -space-x-1.5">
          <Avatar alt="" fallback="H" radius="rounded" className="bg-brand-alt text-brand-alt-foreground ring-2 ring-white" />
          <Avatar alt="" fallback="K" radius="rounded" className="ring-2 ring-white" />
        </span>
        <span className="leading-snug">
          <span className="block font-medium">2 bookings to look at</span>
          <span className="block text-foreground-muted">Friday afternoon is closed</span>
        </span>
      </div>
    </>
  )
}

//#endregion
