'use client'

import { Avatar } from '@bookie/ui/avatar'
import { Badge } from '@bookie/ui/badge'
import { Button } from '@bookie/ui/button'
import { Calendar } from '@bookie/ui/calendar'
import { useState } from 'react'
import { Icon } from './icon'
import { Beam } from './parts'

//#region Types

/**
 * Something the example salon does, with its length and its price.
 */
type Service = { name: string; minutes: number; price: number }

//#endregion

//#region Constants

/**
 * What the example salon offers.
 */
const SERVICES: Service[] = [
  { name: 'Haircut', minutes: 45, price: 35 },
  { name: 'Beard trim', minutes: 30, price: 20 },
  { name: 'Colour', minutes: 120, price: 140 },
]

/**
 * The days that can be chosen, from the first to the last.
 */
const SEASON = { from: '2027-03-16', to: '2027-05-29' }

//#endregion

//#region Component

/**
 * The booking page of an example salon, for the visitor to use as a customer would: a service, a day, a time, a request.
 * Nothing leaves the page.
 *
 * @returns The booking page, in its window
 */
export function Booker() {
  const [service, setService] = useState(SERVICES[0])
  const [day, setDay] = useState('2027-03-18')
  const [time, setTime] = useState<string>()
  const [sent, setSent] = useState(false)

  /**
   * Changes what is asked for, which takes back the time and the request.
   *
   * @param change - Sets the new service or the new day
   */
  function restart(change: () => void) {
    change()
    setTime(undefined)
    setSent(false)
  }

  return (
    <div className="relative mx-auto w-full max-w-196 overflow-hidden rounded-xl border border-separator bg-white shadow-[0_40px_80px_-32px_rgb(0_30_80/0.35)]">
      <div className="flex h-10 items-center border-b border-separator px-4 text-[13px]">
        <span aria-hidden="true" className="flex flex-1 gap-1.5 *:size-2.5 *:rounded-full *:bg-separator">
          <span />
          <span />
          <span />
        </span>
        <span className="rounded-md bg-mist px-3 py-1 text-foreground-muted">Salon Yasmine</span>
        <span className="flex-1" />
      </div>

      <div className="grid divide-separator max-lg:divide-y md:grid-cols-[1fr_1fr] lg:grid-cols-[14.5rem_1fr_13rem] lg:divide-x">
        <div className="p-4 md:max-lg:col-span-2 lg:p-5">
          <Avatar alt="" fallback="S" className="bg-brand text-white" />
          <h3 className="mt-3 text-[17px] leading-tight font-medium tracking-[-0.02em]">Book your visit</h3>
          <p className="mt-0.5 text-[13px] text-foreground-muted">With whoever is free</p>
          <fieldset aria-label="Service" className="mt-5 flex flex-col gap-1.5 md:max-lg:flex-row">
            {SERVICES.map((option) => (
              <button
                key={option.name}
                type="button"
                aria-pressed={option === service}
                onClick={() => restart(() => setService(option))}
                className={`flex min-h-11 flex-1 cursor-pointer items-center justify-between gap-3 rounded-lg border px-2.5 text-start text-[13px] leading-snug transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand ${option === service ? 'border-brand bg-brand-alt/50' : 'border-separator hover:bg-mist'}`}
              >
                <span>
                  <span className="block font-medium">{option.name}</span>
                  <span className="text-[12px] text-foreground-muted">{option.minutes} min</span>
                </span>
                <span className="tabular-nums">{option.price} TND</span>
              </button>
            ))}
          </fieldset>
        </div>

        <div className="grid place-items-center p-3 md:max-lg:border-e md:max-lg:border-separator lg:p-6">
          <Calendar
            aria-label="Day of the visit"
           
           
            state="brand"
            weekStartsOn={1}
            status={false}
            min={SEASON.from}
            max={SEASON.to}
            disabledWeekdays={[0, 1]}
            value={day}
            onValueChange={(next) => next && restart(() => setDay(next))}
            className="border-0 bg-transparent p-0 shadow-none"
          />
        </div>

        <div className="relative h-80 lg:h-auto">
          <div className="absolute inset-0 flex flex-col p-4 lg:p-5">
            <p className="mb-2.5 text-[13px] font-medium">{title(day)}</p>
            {sent ? (
              <output className="enter flex flex-1 flex-col justify-center text-[13px] leading-snug [--turn:0]">
                <span className="size-9">
                  <Icon name="check" />
                </span>
                <span className="mt-4 text-[17px] leading-tight font-medium tracking-[-0.02em]">{time} is held for you</span>
                <span className="mt-1.5 text-foreground-muted">
                  {service.name}, {service.price} TND. The salon says yes, and you get an email.
                </span>
                <Badge label="Waiting for the salon" state="warning" variant="filled" className="mt-4" />
                <Button label="Try another time" state="neutral" variant="outline" className="mt-5 w-full pointer-coarse:h-10" onClick={() => restart(() => {})} />
              </output>
            ) : (
              <ul key={`${day} ${service.name}`} className="-mx-1 flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto p-1 [scrollbar-width:thin]">
                {times(day, service).map((option) => (
                  <li key={option} className="flex shrink-0 gap-1.5">
                    <button
                      type="button"
                      aria-pressed={option === time}
                      onClick={() => setTime(option)}
                      className={`h-8 min-w-0 pointer-coarse:h-11 flex-1 cursor-pointer rounded-lg border text-[13px] font-medium tabular-nums transition-colors focus-visible:outline-2 focus-visible:outline-brand ${option === time ? 'border-brand bg-brand-alt/50 text-brand-alt-foreground' : 'border-border hover:border-brand'}`}
                    >
                      {option}
                    </button>
                    {option === time && <Button label="Request" state="brand" className="h-8 flex-1 pointer-coarse:h-11" onClick={() => setSent(true)} />}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </div>
      <Beam />
    </div>
  )
}

//#endregion

//#region Helpers

/**
 * Writes a day in words.
 *
 * @param day - The day, as an ISO date
 * @returns The day, such as `Thursday 18 March`
 */
function title(day: string): string {
  return new Intl.DateTimeFormat('en-GB', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' }).format(new Date(day)).replace(',', '')
}

/**
 * The free times of an example day: from nine to six with a break at noon, without those that others took.
 *
 * @param day - The day, as an ISO date
 * @param service - The service, which must end before the break or before closing
 * @returns The times, in order
 */
function times(day: string, service: Service): string[] {
  const date = Number(day.slice(8))
  const starts = Array.from({ length: 36 }, (_, index) => 9 * 60 + index * 15)
  return starts
    .filter((start, index) => {
      const end = start + service.minutes
      const fits = end <= 12 * 60 || (start >= 13 * 60 && end <= 18 * 60)
      return fits && (index * 7 + date * 5) % 11 < 4
    })
    .map((start) => `${Math.floor(start / 60)}:${String(start % 60).padStart(2, '0')}`)
}

//#endregion
