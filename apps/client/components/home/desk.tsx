'use client'

import { Avatar } from '@bookie/ui/avatar'
import { Badge } from '@bookie/ui/badge'
import { Button } from '@bookie/ui/button'
import { Input } from '@bookie/ui/input'
import { Switch } from '@bookie/ui/switch'
import { Table, TableBody, TableCell, TableEmpty, TableHead, TableHeader, TableRow } from '@bookie/ui/table'
import { Tab, Tabs } from '@bookie/ui/tabs'
import { useState } from 'react'
import { Icon } from './icon'
import { Beam } from './parts'

//#region Types

/**
 * What the salon said to a request, or `waiting` until it says something.
 */
type Answer = 'waiting' | 'approved' | 'declined'

//#endregion

//#region Constants

/**
 * The requests on the desk of the example salon.
 */
const REQUESTS = [
  { name: 'Hana', service: 'Haircut', when: 'Thu 18, 13:00', staff: 'Dora' },
  { name: 'Skander', service: 'Haircut', when: 'Fri 19, 14:30', staff: 'Sami' },
  { name: 'Rania', service: 'Massage', when: 'Fri 19, 16:00', staff: 'Amel' },
  { name: 'Olfa', service: 'Manicure', when: 'Sat 20, 9:00', staff: 'Ines' },
  { name: 'Walid', service: 'Beard trim', when: 'Sat 20, 10:30', staff: 'Sami' },
]

/**
 * The customers of the example salon.
 */
const CUSTOMERS = [
  { name: 'Hana', visits: 14, missed: 0 },
  { name: 'Karim', visits: 9, missed: 1 },
  { name: 'Leila', visits: 22, missed: 0 },
  { name: 'Omar', visits: 3, missed: 4 },
  { name: 'Yasmine', visits: 6, missed: 0 },
]

/**
 * The services of the example salon: their length and their break in minutes, their price in dinars.
 */
const SERVICES = [
  { name: 'Haircut', minutes: 45, rest: 0, price: 35, staff: ['Dora', 'Sami'] },
  { name: 'Beard trim', minutes: 30, rest: 0, price: 20, staff: ['Sami'] },
  { name: 'Colour', minutes: 120, rest: 15, price: 140, staff: ['Dora'] },
  { name: 'Massage', minutes: 60, rest: 15, price: 80, staff: ['Amel'] },
  { name: 'Manicure', minutes: 60, rest: 0, price: 45, staff: ['Ines'] },
]

/**
 * The opening hours of the example salon, from an hour to another.
 */
const HOURS = [
  { day: 'Tuesday', from: 9, to: 17 },
  { day: 'Wednesday', from: 9, to: 17 },
  { day: 'Thursday', from: 9, to: 20 },
  { day: 'Friday', from: 9, to: 20 },
  { day: 'Saturday', from: 9, to: 14 },
]

/**
 * The look of each answer.
 */
const LOOKS = { waiting: 'warning', approved: 'success', declined: 'neutral' } as const

//#endregion

//#region Component

/**
 * The desk of an example salon, which the visitor can use: requests to answer, customers to sort and block,
 * services, and days to open and close. Nothing leaves the page.
 *
 * @returns The desk, in its window
 */
export function Desk() {
  const [answers, setAnswers] = useState<Record<string, Answer>>({})
  const [blocked, setBlocked] = useState<string[]>(['Omar'])
  const [closed, setClosed] = useState<string[]>([])
  const [search, setSearch] = useState('')
  const waiting = REQUESTS.filter(({ name }) => !answers[name]).length
  const found = CUSTOMERS.filter(({ name }) => name.toLowerCase().includes(search.trim().toLowerCase()))

  return (
    <div className="relative overflow-hidden rounded-xl border border-separator bg-white text-[13px] shadow-[0_32px_64px_-32px_rgb(0_30_80/0.35)]">
      <Tabs aria-label="Desk of the salon" state="brand" className="gap-0" listClassName="px-2 pt-1">
        <Tab value="requests" label="Requests" suffix={waiting > 0 && <Badge key={waiting} count={waiting} state="brand" variant="filled" className="pop" />} className="min-h-66 px-2">
          <Table hoverable>
            <TableHeader>
              <TableRow>
                <TableHead>Customer</TableHead>
                <TableHead className="max-sm:hidden">Service</TableHead>
                <TableHead className="max-[380px]:hidden">When</TableHead>
                <TableHead className="max-md:hidden">With</TableHead>
                <TableHead align="end">Answer</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {REQUESTS.map(({ name, service, when, staff }) => {
                const answer = answers[name] ?? 'waiting'
                return (
                  <TableRow key={name} className="h-11">
                    <TableCell>
                      <Person name={name} note={when} />
                    </TableCell>
                    <TableCell className="max-sm:hidden">{service}</TableCell>
                    <TableCell className="whitespace-nowrap max-[380px]:hidden">{when}</TableCell>
                    <TableCell className="max-md:hidden">{staff}</TableCell>
                    <TableCell align="end">
                      {answer === 'waiting' ? (
                        <span className="inline-flex gap-1">
                          <Button aria-label={`Decline ${name}`} state="neutral" variant="ghost" prefix={<Cross />} onClick={() => setAnswers({ ...answers, [name]: 'declined' })} />
                          <Button label="Approve" aria-label={`Approve ${name}`} onClick={() => setAnswers({ ...answers, [name]: 'approved' })} />
                        </span>
                      ) : (
                        <output className="pop inline-flex">
                          <Badge label={answer} state={LOOKS[answer]} variant="filled" />
                        </output>
                      )}
                    </TableCell>
                  </TableRow>
                )
              })}
            </TableBody>
          </Table>
        </Tab>

        <Tab value="customers" label="Customers" className="min-h-66 px-2">
          <Input
            aria-label="Search customers"
            placeholder="Search customers"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            prefix={
              <span className="size-3.5">
                <Icon name="person" />
              </span>
            }
            className="my-1.5"
          />
          <Table hoverable>
            <TableHeader>
              <TableRow>
                <TableHead sortKey="name">Customer</TableHead>
                <TableHead sortKey="visits" align="end" className="max-[380px]:hidden">
                  Visits
                </TableHead>
                <TableHead sortKey="missed" align="end">
                  Missed
                </TableHead>
                <TableHead align="end">Allowed</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {found.map(({ name, visits, missed }) => (
                <TableRow key={name} className="h-9.5">
                  <TableCell value={name}>
                    <Person name={name} />
                  </TableCell>
                  <TableCell align="end" className="max-[380px]:hidden">{visits}</TableCell>
                  <TableCell align="end" className={missed > 2 ? 'font-medium text-error' : ''}>
                    {missed}
                  </TableCell>
                  <TableCell align="end">
                    <Switch aria-label={`${name} can book`} state="brand" radius="rounded" checked={!blocked.includes(name)} onChange={() => setBlocked(toggled(blocked, name))} className="ms-auto" />
                  </TableCell>
                </TableRow>
              ))}
              {!found.length && <TableEmpty>Nobody with that name</TableEmpty>}
            </TableBody>
          </Table>
        </Tab>

        <Tab value="services" label="Services" className="min-h-66 px-2">
          <Table hoverable>
            <TableHeader>
              <TableRow>
                <TableHead sortKey="service">Service</TableHead>
                <TableHead sortKey="length" align="end">
                  Length
                </TableHead>
                <TableHead align="end" className="max-sm:hidden">
                  Break after
                </TableHead>
                <TableHead sortKey="price" align="end">
                  Price
                </TableHead>
                <TableHead align="end" className="max-[380px]:hidden">Who</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {SERVICES.map(({ name, minutes, rest, price, staff }) => (
                <TableRow key={name} className="h-11">
                  <TableCell className="font-medium">{name}</TableCell>
                  <TableCell align="end" value={minutes} className="whitespace-nowrap">
                    {minutes} min
                  </TableCell>
                  <TableCell align="end" className="text-foreground-muted max-sm:hidden">
                    {rest ? `${rest} min` : 'None'}
                  </TableCell>
                  <TableCell align="end" value={price} className="whitespace-nowrap">
                    {price} TND
                  </TableCell>
                  <TableCell align="end" className="max-[380px]:hidden">
                    <span className="inline-flex -space-x-1.5">
                      {staff.map((person) => (
                        <Avatar key={person} alt={person} fallback={person[0]} radius="rounded" className="size-6 ring-2 ring-white" />
                      ))}
                    </span>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Tab>

        <Tab value="hours" label="Hours" className="min-h-66 px-4 py-2">
          <ul>
            {HOURS.map(({ day, from, to }) => {
              const open = !closed.includes(day)
              return (
                <li key={day} className="flex h-12 items-center gap-3 border-b border-separator last:border-0">
                  <Switch aria-label={`Open on ${day}`} state="brand" radius="rounded" checked={open} onChange={() => setClosed(toggled(closed, day))} />
                  <span className="w-20 font-medium max-[380px]:flex-1">{day}</span>
                  <span aria-hidden="true" className="hatch relative h-5 flex-1 overflow-hidden rounded-sm max-[380px]:hidden">
                    <span style={{ left: `${((from - 8) / 13) * 100}%`, width: `${((to - from) / 13) * 100}%` }} className={`absolute inset-y-0 origin-left rounded-sm bg-brand-alt transition-transform duration-500 ease-[cubic-bezier(0.65,0,0.35,1)] ${open ? '' : 'scale-x-0'}`} />
                  </span>
                  <span className="w-22 shrink-0 text-end whitespace-nowrap text-foreground-muted tabular-nums">{open ? `${from}:00 to ${to}:00` : 'Closed'}</span>
                </li>
              )
            })}
          </ul>
        </Tab>
      </Tabs>
      <Beam />
    </div>
  )
}

//#endregion

//#region Helpers

/**
 * Puts a name in a list, or takes it out when it is there.
 *
 * @param list - The names
 * @param name - The name to put or take
 * @returns The new list
 */
function toggled(list: string[], name: string): string[] {
  return list.includes(name) ? list.filter((other) => other !== name) : [...list, name]
}

/**
 * Someone in a row of a table: their initial and their name.
 * On narrow phones the initial leaves, and the note takes the place of a column that has no room.
 *
 * @param props - The component's props
 * @param props.name - Their name
 * @param props.note - What to say under the name on narrow phones
 * @returns The initial and the name
 */
function Person({ name, note }: { name: string; note?: string }) {
  return (
    <span className="flex items-center gap-2 font-medium">
      <Avatar alt="" fallback={name[0]} radius="rounded" className="size-6 max-[420px]:hidden" />
      <span>
        {name}
        {note && <span className="block text-xs font-normal whitespace-nowrap text-foreground-muted min-[380px]:hidden">{note}</span>}
      </span>
    </span>
  )
}

/**
 * A small cross.
 *
 * @returns The icon
 */
function Cross() {
  return (
    <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true">
      <path d="m4 4 8 8M12 4l-8 8" />
    </svg>
  )
}

//#endregion
