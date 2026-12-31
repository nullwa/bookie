import { Badge } from '@bookie/ui/badge'
import { Button } from '@bookie/ui/button'
import type { ReactNode } from 'react'
import { Icon } from './icon'

/**
 * The status of a booking, with its icon.
 *
 * @param props - The status's props
 * @param props.label - Its text
 * @param props.waiting - Whether the booking waits for an answer. It's confirmed otherwise
 * @returns The badge
 */
export function BookingStatus({ label, waiting = false }: { label: string; waiting?: boolean }) {
  return <Badge state={waiting ? 'warning' : 'success'} variant='filled' label={label} prefix={<Icon name={waiting ? 'waiting' : 'confirmed'} />} />
}

/**
 * A line of a booking: a name and its value, at the two ends.
 *
 * @param props - The line's props
 * @param props.name - The name, in grey
 * @param props.children - The value
 * @returns The line
 */
export function BookingDetail({ name, children }: { name: string; children: ReactNode }) {
  return (
    <div className='flex items-center justify-between gap-2.5 py-1.75'>
      <span className='text-foreground-muted'>{name}</span>
      <span className='flex items-center gap-1.5 font-medium'>{children}</span>
    </div>
  )
}

/**
 * A row of days, one of them chosen. It's a picture: the days can't be pressed.
 *
 * @param props - The row's props
 * @param props.names - The short names of the days
 * @param props.first - The number of the first day
 * @param props.chosen - The number of the chosen day
 * @param props.className - More classes
 * @returns The row
 */
export function BookingDays({ names, first, chosen, className = '' }: { names: string[]; first: number; chosen: number; className?: string }) {
  return (
    <div className={`flex text-sm leading-tight ${className}`}>
      {names.map((name, index) => {
        const on = first + index === chosen
        return (
          <span key={name} className={`grid flex-1 justify-items-center rounded-sm py-1.5 ${on ? 'bg-eclipse text-snow' : ''}`}>
            <span className={on ? 'text-edge' : 'text-foreground-muted'}>{name}</span>
            <strong className='font-semibold'>{first + index}</strong>
          </span>
        )
      })}
    </div>
  )
}

/**
 * The free times of a day, one of them chosen.
 *
 * @param props - The grid's props
 * @param props.times - The times
 * @param props.chosen - The chosen time
 * @param props.onChoose - Called with the time that is pressed. Left out in a picture
 * @returns The grid
 */
export function BookingTimes({ times, chosen, onChoose }: { times: string[]; chosen: string; onChoose?: (time: string) => void }) {
  return (
    <div className='grid grid-cols-3 gap-1.5'>
      {times.map((time) => (
        <Button key={time} label={time} state={time === chosen ? 'brand' : 'neutral'} variant={time === chosen ? 'solid' : 'outline'} aria-pressed={time === chosen} onClick={() => onChoose?.(time)} />
      ))}
    </div>
  )
}
