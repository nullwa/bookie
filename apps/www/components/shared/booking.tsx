import type { FC, ReactNode } from 'react'

import { Button } from '@bookie/ui/button'

/**
 * The props of {@link BookingDetail}.
 */
interface BookingDetailProps {
  /**
   * The name, in grey.
   */
  name: string
  /**
   * The value.
   */
  children: ReactNode
}

/**
 * A line of a booking: a name and its value, at the two ends.
 *
 * @param props - The line's props
 * @returns The line
 */
export const BookingDetail: FC<BookingDetailProps> = ({ name, children }) => {
  return (
    <div className='flex items-center justify-between gap-2.5 py-1.75'>
      <span className='text-foreground-muted'>{name}</span>
      <span className='flex items-center gap-1.5 font-medium'>{children}</span>
    </div>
  )
}

/**
 * The props of {@link BookingDays}.
 */
interface BookingDaysProps {
  /**
   * The short names of the days.
   */
  names: string[]
  /**
   * The number of the first day.
   */
  first: number
  /**
   * The number of the chosen day.
   */
  chosen: number
  /**
   * More classes.
   */
  className?: string
}

/**
 * A row of days, one of them chosen. It's a picture: the days can't be pressed.
 *
 * @param props - The row's props
 * @returns The row
 */
export const BookingDays: FC<BookingDaysProps> = ({ names, first, chosen, className = '' }) => {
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
 * The props of {@link BookingTimes}.
 */
interface BookingTimesProps {
  /**
   * The times.
   */
  times: string[]
  /**
   * The chosen time.
   */
  chosen: string
  /**
   * Whether they're all on one row on a desktop. They're in rows of three otherwise.
   */
  wide?: boolean
  /**
   * Called with the time that is pressed. Left out in a picture.
   */
  onChoose?: (time: string) => void
}

/**
 * The free times of a day, one of them chosen.
 *
 * @param props - The grid's props
 * @returns The grid
 */
export const BookingTimes: FC<BookingTimesProps> = ({ times, chosen, wide = false, onChoose }) => {
  return (
    <div className={`grid grid-cols-3 gap-1.5 ${wide ? 'desk:grid-cols-6' : ''}`}>
      {times.map((time) => (
        <Button key={time} label={time} state={time === chosen ? 'brand' : 'neutral'} variant={time === chosen ? 'solid' : 'outline'} aria-pressed={time === chosen} onClick={() => onChoose?.(time)} />
      ))}
    </div>
  )
}
