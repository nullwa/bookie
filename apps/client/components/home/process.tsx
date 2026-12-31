'use client'

import { Avatar } from '@bookie/ui/avatar'
import { Badge } from '@bookie/ui/badge'
import { Button } from '@bookie/ui/button'
import { Switch } from '@bookie/ui/switch'
import { type ReactNode, useState } from 'react'
import { Tap } from './parts'
import { Rail } from './rail'
import { useLoop } from './use-loop'
import { Wall } from './wall'

//#region Constants

/**
 * The services of the example salon. The last one is added while the visitor watches.
 */
const SERVICES = [
  { name: 'Haircut', minutes: 45, price: 35 },
  { name: 'Beard trim', minutes: 30, price: 20 },
  { name: 'Colour', minutes: 120, price: 140 },
]

/**
 * The emails of a booking, the newest first.
 */
const EMAILS = [
  { when: 'Wed 14:00', title: 'See you tomorrow', text: 'A reminder, one day before.', dot: 'bg-brand' },
  { when: 'Mon 10:45', title: 'You’re booked', text: 'Haircut with Dora, Thursday at 14:00.', dot: 'bg-success' },
  { when: 'Mon 10:42', title: 'We got your request', text: 'Dora has to approve it. Your time is held.', dot: 'bg-warning' },
]

//#endregion

//#region Component

/**
 * How a booking happens, in four coloured cards. Their scenes play by themselves, and the third is for the visitor to play.
 *
 * @returns The section
 */
export function Process() {
  return (
    <Rail id="how" title="From a free hour to a full day." rest="Four steps, and you do the first one only once.">
      <Step number={1} ground="bg-linear-to-br from-[#0b2545] to-[#0a4a8f]" title="Add your services" text="Each with its length, its price and who does it.">
        <Services />
      </Step>
      <Step number={2} ground="bg-linear-to-br from-[#3f3fc4] to-[#5b5cf0]" title="Customers pick a time" text="They only see hours that are really free.">
        <Phone />
      </Step>
      <Step number={3} ground="bg-linear-to-br from-[#2b56d0] to-[#0272d5]" title="You say yes or no" text="Or let Bookie confirm for you. Try it here.">
        <Request />
      </Step>
      <Step number={4} ground="bg-linear-to-br from-[#0467c4] to-[#0a7dd2]" title="Everyone is told" text="From the first email to the reminder the day before.">
        <Emails />
      </Step>
    </Rail>
  )
}

//#endregion

//#region Helpers

/**
 * One step: its words on the left, and the scene where it happens on the right.
 *
 * @param props - The component's props
 * @param props.number - Its place in the order
 * @param props.ground - Its colour, as a class
 * @param props.title - What happens
 * @param props.text - A sentence about it
 * @param props.children - The scene
 * @returns The card, as an item of a list
 */
function Step({ number, ground, title, text, children }: { number: number; ground: string; title: string; text: string; children: ReactNode }) {
  return (
    <li className={`relative grid w-[min(56rem,100%)] shrink-0 snap-start grid-cols-1 overflow-hidden rounded-xl md:h-96 md:grid-cols-[1fr_1.25fr] ${ground}`}>
      <Wall shape="right" ink="white" />
      <div className="relative flex flex-col p-6 text-white md:p-7">
        <span className="font-mono text-[14px]">0{number}</span>
        <h3 className="mt-6 text-[clamp(1.5rem,2.6vw,1.75rem)] leading-[1.15] font-medium tracking-[-0.035em] text-balance md:mt-auto">{title}</h3>
        <p className="mt-2 max-w-75 text-[15px] leading-[1.45] text-pretty">{text}</p>
      </div>
      <div className="relative grid h-96 min-w-0 grid-cols-1 place-items-center overflow-hidden px-5 text-foreground-primary md:h-auto md:px-8">{children}</div>
    </li>
  )
}

/**
 * The services of a salon, while someone adds one and publishes the page.
 *
 * @returns The scene
 */
function Services() {
  const [ref, step] = useLoop<HTMLDivElement>(4, 1700)
  const cursor = ['left-[52%] top-[88%]', 'left-[52%] top-[88%]', 'left-[80%] top-[14%]', 'left-[80%] top-[14%]'][step]

  return (
    <div ref={ref} aria-hidden="true" className="relative w-full max-w-115 rounded-xl bg-white text-[14px] shadow-[0_24px_48px_-20px_rgb(0_0_0/0.3)]">
      <div className="flex h-14 items-center gap-3 border-b border-separator px-4">
        <span className="font-medium">Services</span>
        <span className="truncate text-foreground-muted">Salon Yasmine</span>
        <span className={`ms-auto rounded-lg px-3 py-1.5 font-medium transition-colors duration-300 ${step === 3 ? 'bg-success-alt text-success-alt-foreground' : 'bg-eclipse text-white'}`}>{step === 3 ? 'Published' : 'Publish'}</span>
      </div>
      <div className="p-2">
        {SERVICES.map(({ name, minutes, price }, index) => (
          <div key={name} className={`flex h-14 items-center gap-2 rounded-lg px-2 sm:gap-3 sm:px-3 transition-[opacity,translate,scale,background-color] duration-600 ease-spring ${index === 2 && step === 0 ? 'translate-y-6 scale-95 opacity-0' : ''} ${index === 2 && step === 1 ? 'bg-brand-alt' : ''}`}>
            <span className="me-auto font-medium whitespace-nowrap">{name}</span>
            <span className="rounded-md whitespace-nowrap bg-background-primary px-2 py-1 text-[13px] text-foreground-muted tabular-nums">{minutes} min</span>
            <span className="w-15 shrink-0 text-end whitespace-nowrap tabular-nums">{price} TND</span>
          </div>
        ))}
        <div className="mt-1 flex h-11 items-center justify-center rounded-lg border border-dashed border-border text-foreground-muted">Add a service</div>
      </div>
      <span className={`absolute flex items-start transition-[left,top] duration-900 ease-[cubic-bezier(0.5,0,0.1,1)] ${cursor}`}>
        {step % 2 === 1 && (
          <span key={step} className="absolute top-0.5 left-0.5 text-brand">
            <Tap />
          </span>
        )}
        <svg viewBox="0 0 16 16" className="size-5 drop-shadow">
          <path d="M2 1.5 13.5 7 8.3 8.5 6 13.500z" fill="#18181b" stroke="white" strokeWidth="1.2" strokeLinejoin="round" />
        </svg>
        <span className="mt-4 flex items-center rounded-md bg-eclipse px-2 py-0.5 text-[12px] font-medium text-white">
          Dora
        </span>
      </span>
    </div>
  )
}

/**
 * The phone of a customer, from choosing a time to sending the request.
 *
 * @returns The scene
 */
function Phone() {
  const [ref, step] = useLoop<HTMLDivElement>(4, 1700)
  const sent = step > 1

  return (
    <div ref={ref} aria-hidden="true" className="relative h-92 w-56 self-end rounded-t-[2.25rem] border-x-[7px] border-t-[7px] border-eclipse bg-white px-3.5 pt-12 text-[13px] shadow-[0_24px_48px_-20px_rgb(0_0_0/0.4)]">
      <span className={`absolute top-2.5 left-1/2 flex h-7 -translate-x-1/2 items-center justify-center overflow-hidden rounded-full bg-eclipse text-[11px] font-medium whitespace-nowrap text-white transition-[width] duration-700 ease-spring ${sent ? 'w-38' : 'w-18'}`}>
        <span className={`flex items-center gap-1.5 transition-opacity duration-300 ${sent ? 'opacity-100' : 'opacity-0'}`}>
          <span className="size-1.5 rounded-full bg-warning" />
          14:00 is held for you
        </span>
      </span>
      <div className="flex items-center gap-2.5">
        <Avatar alt="" fallback="S" />
        <span>
          <span className="block font-medium">Haircut</span>
          <span className="text-foreground-muted">45 min, 35 TND</span>
        </span>
      </div>
      <p className="mt-4 mb-2 text-foreground-muted">Thursday</p>
      <div className="grid grid-cols-2 gap-1.5 tabular-nums">
        {['10:15', '11:00', '13:30', '14:00', '15:30', '16:45'].map((time) => (
          <span key={time} className={`relative grid h-10 place-items-center rounded-lg border font-medium transition-colors duration-300 ${time === '14:00' && step > 0 ? 'border-brand bg-brand text-white' : 'border-border'}`}>
            {time}
            {time === '14:00' && step === 1 && <Tap />}
          </span>
        ))}
      </div>
      <span className={`relative mt-3 grid h-11 place-items-center rounded-lg font-medium transition-colors duration-300 ${sent ? 'bg-warning-alt text-warning-alt-foreground' : step === 1 ? 'bg-eclipse text-white' : 'bg-background-primary text-foreground-muted'}`}>
        {sent ? 'Request sent' : 'Request this time'}
        {step === 2 && <Tap />}
      </span>
    </div>
  )
}

/**
 * A request the visitor can answer, and the switch that answers for them.
 *
 * @returns The scene
 */
function Request() {
  const [answer, setAnswer] = useState<'waiting' | 'approved' | 'declined'>('waiting')
  const [auto, setAuto] = useState(false)
  const shown = auto ? 'approved' : answer
  const states = { waiting: 'warning', approved: 'success', declined: 'neutral' } as const

  return (
    <div className="w-full max-w-80 rounded-xl bg-white p-4 text-[14px] shadow-[0_24px_48px_-20px_rgb(0_0_0/0.45)]">
      <div className="flex items-center gap-3">
        <Avatar alt="" fallback="H" radius="rounded" />
        <p className="me-auto leading-snug">
          <span className="block font-medium">Hana</span>
          <span className="text-[14px] text-foreground-muted">Haircut, Thu 14:00</span>
        </p>
        <output>
          <Badge label={shown} state={states[shown]} variant="filled" />
        </output>
      </div>
      <div className="mt-4 grid grid-cols-2 gap-2">
        {shown === 'waiting' ? (
          <>
            <Button label="Decline" state="neutral" variant="outline" className="pointer-coarse:h-10" onClick={() => setAnswer('declined')} />
            <Button label="Approve" className="pointer-coarse:h-10" onClick={() => setAnswer('approved')} />
          </>
        ) : (
          <Button label={auto ? 'Confirmed by Bookie' : 'Ask me again'} state="neutral" variant="outline" disabled={auto} className="col-span-2 pointer-coarse:h-10" onClick={() => setAnswer('waiting')} />
        )}
      </div>
      <Switch label="Confirm automatically" variant="card" placement="end" state="brand" radius="rounded" checked={auto} onChange={(event) => setAuto(event.target.checked)} className="mt-3 w-full justify-between rounded-lg" />
    </div>
  )
}

/**
 * The inbox of the customer, where each new email pushes the others down.
 *
 * @returns The scene
 */
function Emails() {
  const [ref, step] = useLoop<HTMLDivElement>(5, 1500)

  return (
    <div ref={ref} className="h-78 w-full max-w-110 overflow-hidden rounded-xl bg-white text-[14px] shadow-[0_24px_48px_-20px_rgb(0_0_0/0.3)]">
      <div className="flex h-13 items-center gap-2.5 border-b border-separator px-4">
        <Avatar alt="" fallback="H" radius="rounded" />
        <span className="font-medium">Hana’s inbox</span>
      </div>
      <ul className="p-2">
        {EMAILS.map(({ when, title, text, dot }, index) => (
          <li key={title} className={`grid transition-[grid-template-rows,opacity,scale] duration-700 ease-spring ${step > EMAILS.length - 1 - index ? 'grid-rows-[1fr]' : 'scale-90 grid-rows-[0fr] opacity-0'}`}>
            <div className="flex gap-3 overflow-hidden px-3 *:my-3">
            <span aria-hidden="true" className={`mt-4.5! size-2 shrink-0 rounded-full ${dot}`} />
            <span className="me-auto">
              <span className="block font-medium">{title}</span>
              <span className="text-foreground-muted">{text}</span>
            </span>
            <span className="text-[12px] whitespace-nowrap text-foreground-muted tabular-nums">{when}</span>
            </div>
          </li>
        ))}
      </ul>
    </div>
  )
}

//#endregion
