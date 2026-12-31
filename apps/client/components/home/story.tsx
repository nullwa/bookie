'use client'

import { Avatar } from '@bookie/ui/avatar'
import { Badge } from '@bookie/ui/badge'
import { type ReactNode, useState } from 'react'
import { Icon } from './icon'
import { Heading } from './parts'
import { useLoop } from './use-loop'
import { Wall } from './wall'

//#region Constants

/**
 * How long each part of the story stays, in milliseconds.
 */
const PACE = 5000

/**
 * The parts of the story.
 */
const PARTS: { title: string; text: string; scene: () => ReactNode }[] = [
  { title: 'Stop answering “Are you free?”', text: 'Messages come in while your hands are busy.', scene: Messages },
  { title: 'Share one link', text: 'It shows the hours that are really free, day and night.', scene: Link },
  { title: 'Say yes, and it’s in the calendar', text: 'The customer is told, and nobody else can take the hour.', scene: Booked },
]

/**
 * The messages of a morning without the product.
 */
const MESSAGES = [
  { name: 'Hana', text: 'Hi! Are you free on Thursday?', at: '9:12' },
  { name: 'Karim', text: 'Can I come at 5 instead of 4?', at: '9:26' },
  { name: 'Hana', text: 'Or Friday, after work?', at: '9:40' },
  { name: 'Leila', text: 'Hello? Did you see my message?', at: '10:05' },
  { name: 'Omar', text: 'Missed call', at: '10:18' },
]

//#endregion

//#region Component

/**
 * How a booking was made before and how it is made now, told in three parts.
 * They follow one another until the visitor chooses one.
 *
 * @returns The story: its parts on the left, and the scene of the current one on the right
 */
export function Story() {
  const [playing, setPlaying] = useState(true)
  const [ref, step, setStep] = useLoop<HTMLDivElement>(PARTS.length, PACE, playing)
  const Scene = PARTS[step].scene

  return (
    <div className="grid grid-cols-1 md:grid-cols-2">
      <div className="flex flex-col">
        <Heading title="Booking took ten messages." rest="Now it takes one link." />
        <ol className="flex flex-col gap-2 px-2 pb-2 md:mt-auto">
          {PARTS.map(({ title, text }, index) => (
            <li key={title}>
              <button
                type="button"
                aria-pressed={index === step}
                onClick={() => {
                  setPlaying(false)
                  setStep(index)
                }}
                className={`relative w-full cursor-pointer overflow-hidden rounded-xl border px-4 py-2.5 text-start transition-colors duration-300 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand md:px-6 ${index === step ? 'border-border bg-white shadow-[0_12px_24px_-16px_rgb(0_30_80/0.25)]' : 'border-transparent bg-mist text-foreground-muted hover:text-foreground-primary'}`}
              >
                <span className="block text-[15px] leading-snug font-medium tracking-[-0.015em]">{title}</span>
                <span className={`grid transition-[grid-template-rows,opacity] duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] ${index === step ? 'grid-rows-[1fr]' : 'grid-rows-[0fr] opacity-0'}`}>
                  <span className="overflow-hidden text-[13px] leading-snug text-foreground-muted">{text}</span>
                </span>
                {index === step && playing && <span style={{ animationDuration: `${PACE}ms` }} className="fill absolute inset-x-0 bottom-0 h-0.5 origin-left bg-brand" />}
              </button>
            </li>
          ))}
        </ol>
      </div>
      <div className="p-2">
        <div ref={ref} aria-hidden="true" className="relative grid h-104 grid-cols-1 place-items-center overflow-hidden rounded-xl bg-linear-to-br from-[#0b2545] via-[#0a4a8f] to-[#0272d5] px-4 md:h-116 md:px-5 lg:px-10">
          <Wall shape="corners" ink="white" signal={step} />
          <div key={step} className="relative w-full max-w-88">
            <Scene />
          </div>
        </div>
      </div>
    </div>
  )
}

//#endregion

//#region Helpers

/**
 * The inbox of a busy morning, which fills line by line.
 *
 * @returns The scene
 */
function Messages() {
  return (
    <div className="rounded-xl bg-white p-2 text-[13px] shadow-[0_32px_64px_-24px_rgb(0_0_0/0.6)]">
      <p className="flex items-center justify-between px-3 pt-2 pb-3 font-medium">
        Messages <Badge label="5 unread" state="error" variant="filled" />
      </p>
      {MESSAGES.map(({ name, text, at }, index) => (
        <div key={at} style={{ animationDelay: `${index * 350}ms` }} className="enter flex items-center gap-3 border-t border-separator px-3 py-2 leading-snug">
          <Avatar alt="" fallback={name[0]} radius="rounded" />
          <span className="min-w-0 flex-1">
            <span className="block font-medium">{name}</span>
            <span className="block truncate text-foreground-muted">{text}</span>
          </span>
          <span className="self-start text-[12px] text-foreground-muted tabular-nums">{at}</span>
        </div>
      ))}
    </div>
  )
}

/**
 * The page of the salon, sent as an answer.
 *
 * @returns The scene
 */
function Link() {
  return (
    <div className="flex flex-col gap-3 text-[13px]">
      <p className="enter me-auto rounded-2xl rounded-es-md bg-white/15 px-4 py-2.5 text-white [--turn:0]">Hi! Are you free on Thursday?</p>
      <div className="enter ms-auto w-[88%] overflow-hidden rounded-2xl rounded-ee-md bg-white shadow-[0_32px_64px_-24px_rgb(0_0_0/0.6)] [--turn:9]">
        <div className="flex items-center gap-3 p-4">
          <Avatar alt="" fallback="S" className="bg-brand text-white" />
          <span className="leading-snug">
            <span className="block text-[15px] font-medium">Salon Yasmine</span>
            <span className="text-foreground-muted">Pick a time that suits you</span>
          </span>
        </div>
        <div className="grid grid-cols-3 gap-1.5 px-4 pb-4 tabular-nums">
          {['10:15', '11:00', '13:30', '14:00', '15:30', '16:45'].map((time, index) => (
            <span key={time} style={{ animationDelay: `${1000 + index * 90}ms` }} className="enter grid h-10 place-items-center rounded-lg border border-border font-medium">
              {time}
            </span>
          ))}
        </div>
      </div>
      <p className="enter me-auto rounded-2xl rounded-es-md bg-white/15 px-4 py-2.5 text-white [--turn:28]">Done, Thursday at 14:00!</p>
    </div>
  )
}

/**
 * The booking in the calendar, and the email that tells the customer.
 *
 * @returns The scene
 */
function Booked() {
  return (
    <div className="text-[13px]">
      <div className="rounded-xl bg-white p-4 shadow-[0_32px_64px_-24px_rgb(0_0_0/0.6)]">
        <p className="pb-3 text-[15px] font-medium">
          Thursday <span className="text-foreground-muted">18 March</span>
        </p>
        {[
          ['13:00', 'Break', 'bg-mist text-foreground-muted'],
          ['14:00', 'Hana, haircut', 'enter bg-brand text-white [--turn:8]'],
          ['15:00', 'Rim, colour', 'bg-brand-alt text-brand-alt-foreground'],
        ].map(([at, text, look]) => (
          <div key={at} className="flex gap-3 border-t border-separator py-1.5">
            <span className="w-10 pt-1 text-[12px] text-foreground-muted tabular-nums">{at}</span>
            <span className={`h-14 flex-1 rounded-lg px-3 py-2 font-medium ${look}`}>{text}</span>
          </div>
        ))}
      </div>
      <div className="enter relative -mt-3 ms-auto flex w-fit items-center gap-3 rounded-xl border border-separator bg-white p-3 pe-5 shadow-[0_24px_48px_-16px_rgb(0_0_0/0.5)] [--turn:20]">
        <span className="size-6">
          <Icon name="mail" />
        </span>
        <span className="leading-snug">
          <span className="block font-medium">You’re booked</span>
          <span className="text-foreground-muted">Sent to Hana</span>
        </span>
      </div>
    </div>
  )
}

//#endregion
